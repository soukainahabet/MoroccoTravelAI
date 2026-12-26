package ma.moroccotravel.api.controller;

import ma.moroccotravel.api.dto.AssistantEstimateRequest;
import ma.moroccotravel.api.dto.AssistantPlanRequest;
import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.Standing;
import ma.moroccotravel.api.entity.TravelTheme;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.RateLimitExceededException;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import java.time.Duration;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.never;
import ma.moroccotravel.api.config.CorsConfig;
import ma.moroccotravel.api.config.SecurityConfig;
import ma.moroccotravel.api.dto.AssistantPlanResponse;
import ma.moroccotravel.api.dto.AssistantSaveRequest;
import ma.moroccotravel.api.dto.AssistantStatusResponse;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.security.JwtUserAuthenticationConverter;
import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import ma.moroccotravel.api.service.AssistantService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Assistant IA : réservé aux utilisateurs connectés, validation de la demande, 503 explicite si indisponible. */
@WebMvcTest(AssistantController.class)
@ActiveProfiles("test")
@Import({SecurityConfig.class, CorsConfig.class, RestSecurityErrorHandler.class})
class AssistantControllerTest {

    private static final String PLAN_BODY = """
            {"destinationId": 1, "startDate": "2027-01-10", "days": 3, "travelerProfile": "FAMILY",
             "travelerCount": 4, "budget": 8000, "preferences": ["NATURE"], "message": "Avec deux enfants"}
            """;

    private static final String ESTIMATE_BODY = """
            {"parameters": {"destinationId": 1, "startDate": "2027-01-10", "days": 3, "travelerProfile": "FAMILY",
                            "travelerCount": 4, "budget": 8000, "preferences": ["NATURE"], "message": null},
             "summary": "Résumé", "rationale": "",
             "days": [{"dayNumber": 1, "title": "Arrivée",
                       "steps": [{"listingId": 10, "startTime": "15:00", "durationMinutes": 60}]}]}
            """;

    @Autowired
    private MockMvc mockMvc;
    @MockitoBean
    private AssistantService assistantService;
    @MockitoBean
    private JwtUserAuthenticationConverter jwtConverter;

    private static RequestPostProcessor user() {
        return jwt().jwt(token -> token.subject("7")).authorities(new SimpleGrantedAuthority("ROLE_USER"));
    }

    private static AssistantPlanResponse plan() {
        return plan(List.of());
    }

    private static AssistantPlanResponse plan(List<AssistantPlanResponse.Advisory> advisories) {
        return new AssistantPlanResponse("PLAN", List.of(), "Résumé", "",
                null, LocalDate.of(2027, 1, 10), LocalDate.of(2027, 1, 12), 4, new BigDecimal("8000"),
                new BigDecimal("6000"), true, true, List.of(), List.of(), "Anthropic Claude", "claude-opus-5-5",
                null, null, false, List.of(new AssistantPlanResponse.Issue("MISSING_DAY", 3, "Jour 3 : rien")),
                CurrencyCode.MAD, null, null, null, advisories);
    }

    @Test
    void endpoints_requireAuthentication() throws Exception {
        mockMvc.perform(get("/api/assistant/status")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/assistant/plan").contentType(MediaType.APPLICATION_JSON).content(PLAN_BODY))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/assistant/estimate").contentType(MediaType.APPLICATION_JSON).content(ESTIMATE_BODY))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(assistantService);
    }

    @Test
    void status_returnsAvailability() throws Exception {
        when(assistantService.status()).thenReturn(new AssistantStatusResponse(false, "Anthropic Claude",
                "claude-opus-5-5", "non configuré"));

        mockMvc.perform(get("/api/assistant/status").with(user()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.model").value("claude-opus-5-5"));
    }

    @Test
    void plan_invalidRequest_returns400WithFieldErrors() throws Exception {
        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"startDate\": \"2027-01-10\", \"days\": 30}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.destinationId").exists())
                .andExpect(jsonPath("$.fieldErrors.days").exists());
        verifyNoInteractions(assistantService);
    }

    @Test
    void plan_returnsVerifiedPlan() throws Exception {
        when(assistantService.plan(eq(7L), any())).thenReturn(plan());

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON).content(PLAN_BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PLAN"))
                .andExpect(jsonPath("$.withinBudget").value(true))
                .andExpect(jsonPath("$.complete").value(false))
                .andExpect(jsonPath("$.issues[0].code").value("MISSING_DAY"))
                .andExpect(jsonPath("$.issues[0].dayNumber").value(3))
                .andExpect(jsonPath("$.advisories").isArray())
                .andExpect(jsonPath("$.advisories").isEmpty());
    }

    @Test
    void plan_returnsAdvisories_separatelyFromIssuesAndWarnings() throws Exception {
        when(assistantService.plan(eq(7L), any())).thenReturn(plan(List.of(
                new AssistantPlanResponse.Advisory("CATALOG_TRUNCATED",
                        "L'assistant a sélectionné parmi 150 des 151 services disponibles pour votre séjour."),
                new AssistantPlanResponse.Advisory("PREFERENCE_UNAVAILABLE",
                        "Aucune activité Musée n'est disponible pour votre séjour à cette destination."))));

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON).content(PLAN_BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.advisories.length()").value(2))
                .andExpect(jsonPath("$.advisories[0].code").value("CATALOG_TRUNCATED"))
                .andExpect(jsonPath("$.advisories[0].message").value(
                        "L'assistant a sélectionné parmi 150 des 151 services disponibles pour votre séjour."))
                .andExpect(jsonPath("$.advisories[1].code").value("PREFERENCE_UNAVAILABLE"))
                .andExpect(jsonPath("$.issues.length()").value(1))
                .andExpect(jsonPath("$.warnings").isEmpty())
                .andExpect(jsonPath("$.complete").value(false));
    }

    @Test
    void plan_quotaExceeded_returns429_withRetryAfter_andFrenchMessage() throws Exception {
        when(assistantService.plan(eq(7L), any())).thenThrow(new RateLimitExceededException(
                "Limite atteinte : 10 générations de programme au plus par heure. Réessayez dans 12 minutes.",
                Duration.ofMinutes(12)));

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON).content(PLAN_BODY))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "720"))
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.message").value(
                        "Limite atteinte : 10 générations de programme au plus par heure. Réessayez dans 12 minutes."));
    }

    @Test
    void estimate_rechecksTheEditedPlan_withoutUserQuota() throws Exception {
        when(assistantService.estimate(any(AssistantEstimateRequest.class))).thenReturn(plan());

        mockMvc.perform(post("/api/assistant/estimate").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content(ESTIMATE_BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estimatedTotal").value(6000));
        ArgumentCaptor<AssistantEstimateRequest> captor = ArgumentCaptor.forClass(AssistantEstimateRequest.class);
        verify(assistantService).estimate(captor.capture());
        assertThat(captor.getValue().parameters().travelerCount()).isEqualTo(4);
        assertThat(captor.getValue().days().getFirst().steps().getFirst().listingId()).isEqualTo(10L);
        verify(assistantService, never()).plan(any(), any());
    }

    @Test
    void estimate_invalidPlan_returns400() throws Exception {
        mockMvc.perform(post("/api/assistant/estimate").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"parameters": {"startDate": "2027-01-10", "days": 3},
                                 "days": [{"dayNumber": 15, "steps": [{"durationMinutes": 0}]}]}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors['parameters.destinationId']").exists())
                .andExpect(jsonPath("$.fieldErrors['days[0].dayNumber']").exists());
        verifyNoInteractions(assistantService);
    }

    @Test
    void plan_providerUnavailable_returns503WithExplicitMessage() throws Exception {
        when(assistantService.plan(eq(7L), any())).thenThrow(new ExternalServiceException("L'assistant IA n'est pas configuré"));

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON).content(PLAN_BODY))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message").value("L'assistant IA n'est pas configuré"));
    }

    @Test
    void save_usesUserFromToken_andReturns201() throws Exception {
        ItineraryResponse created = mock(ItineraryResponse.class);
        when(created.id()).thenReturn(40L);
        when(assistantService.save(eq(7L), any(AssistantSaveRequest.class))).thenReturn(created);
        String body = """
                {"itinerary": {"title": "Marrakech en famille", "startDate": "2027-01-10", "endDate": "2027-01-12",
                               "mainDestinationId": 1},
                 "items": [{"listingId": 10, "visitDate": "2027-01-10", "startTime": "15:00", "durationMinutes": 60}]}
                """;

        mockMvc.perform(post("/api/assistant/itineraries").with(user()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/itineraries/40"));
        verify(assistantService).save(eq(7L), any(AssistantSaveRequest.class));
    }

    @Test
    void save_invalidItinerary_returns400() throws Exception {
        mockMvc.perform(post("/api/assistant/itineraries").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"itinerary\": {\"title\": \"\"}, \"items\": []}"))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(assistantService);
    }

    // --- P1.a : durée de 1 à 14 jours (validation Jakarta réelle) ------------------------------------------

    private static String planBody(int days) {
        return """
                {"destinationId": 1, "startDate": "2027-01-10", "days": %d, "travelerProfile": "COUPLE", "travelerCount": 2}
                """.formatted(days);
    }

    private static String estimateBody(int days, int... dayNumbers) {
        String list = java.util.Arrays.stream(dayNumbers)
                .mapToObj(n -> "{\"dayNumber\": %d, \"title\": \"Jour\", \"steps\": []}".formatted(n))
                .collect(java.util.stream.Collectors.joining(", "));
        return """
                {"parameters": {"destinationId": 1, "startDate": "2027-01-10", "days": %d}, "summary": "", "rationale": "",
                 "days": [%s]}
                """.formatted(days, list);
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 10, 14})
    void plan_from1To14Days_isAccepted(int days) throws Exception {
        when(assistantService.plan(eq(7L), any())).thenReturn(plan());

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON).content(planBody(days)))
                .andExpect(status().isOk());
        ArgumentCaptor<AssistantPlanRequest> captor = ArgumentCaptor.forClass(AssistantPlanRequest.class);
        verify(assistantService).plan(eq(7L), captor.capture());
        assertThat(captor.getValue().days()).isEqualTo(days);
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 15, 30})
    void plan_outside1To14Days_isRejectedWith400(int days) throws Exception {
        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON).content(planBody(days)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.days").value("La durée doit être comprise entre 1 et 14 jours"));
        verifyNoInteractions(assistantService);
    }

    @Test
    void estimate_14DayPlan_withDay14_isAccepted() throws Exception {
        when(assistantService.estimate(any(AssistantEstimateRequest.class))).thenReturn(plan());
        int[] all = java.util.stream.IntStream.rangeClosed(1, 14).toArray();

        mockMvc.perform(post("/api/assistant/estimate").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content(estimateBody(14, all)))
                .andExpect(status().isOk());
        ArgumentCaptor<AssistantEstimateRequest> captor = ArgumentCaptor.forClass(AssistantEstimateRequest.class);
        verify(assistantService).estimate(captor.capture());
        assertThat(captor.getValue().days()).hasSize(14);
        assertThat(captor.getValue().days().getLast().dayNumber()).isEqualTo(14);
    }

    @Test
    void estimate_day15_or15Days_isRejectedWith400() throws Exception {
        mockMvc.perform(post("/api/assistant/estimate").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content(estimateBody(14, 15)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors['days[0].dayNumber']").value("Numéro de jour invalide"));
        mockMvc.perform(post("/api/assistant/estimate").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content(estimateBody(15, java.util.stream.IntStream.rangeClosed(1, 15).toArray())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.days").value("Un plan ne peut pas dépasser 14 jours"))
                .andExpect(jsonPath("$.fieldErrors['parameters.days']").value("La durée doit être comprise entre 1 et 14 jours"));
        verifyNoInteractions(assistantService);
    }

    // --- P1.b : devise du budget --------------------------------------------------------------------------

    private static String planIn(String currency) {
        return """
                {"destinationId": 1, "startDate": "2027-01-10", "days": 3, "budget": 1000, "currency": "%s"}
                """.formatted(currency);
    }

    @ParameterizedTest
    @EnumSource(CurrencyCode.class)
    void plan_acceptsTheSixCurrencies(CurrencyCode currency) throws Exception {
        when(assistantService.plan(eq(7L), any())).thenReturn(plan());

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content(planIn(currency.name())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currency").value("MAD"));
        ArgumentCaptor<AssistantPlanRequest> captor = ArgumentCaptor.forClass(AssistantPlanRequest.class);
        verify(assistantService).plan(eq(7L), captor.capture());
        assertThat(captor.getValue().currency()).isEqualTo(currency);
    }

    @Test
    void plan_unknownCurrency_returns400_withoutCallingTheService() throws Exception {
        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content(planIn("XYZ")))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(assistantService);
    }

    @Test
    void plan_withoutCurrency_staysAccepted_asDirhams() throws Exception {
        when(assistantService.plan(eq(7L), any())).thenReturn(plan());

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON).content(PLAN_BODY))
                .andExpect(status().isOk());
        ArgumentCaptor<AssistantPlanRequest> captor = ArgumentCaptor.forClass(AssistantPlanRequest.class);
        verify(assistantService).plan(eq(7L), captor.capture());
        assertThat(captor.getValue().currency()).isNull();
        assertThat(captor.getValue().currencyOrMad()).isEqualTo(CurrencyCode.MAD);
    }

    @Test
    void rateUnavailable_returns503_withTheServerMessage_forPlanAndEstimate() throws Exception {
        String message = "Taux de change indisponible pour le moment : réessayez plus tard ou choisissez le dirham (MAD)";
        when(assistantService.plan(eq(7L), any())).thenThrow(new ExternalServiceException(message));
        when(assistantService.estimate(any(AssistantEstimateRequest.class))).thenThrow(new ExternalServiceException(message));

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON).content(planIn("EUR")))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message").value(message));
        mockMvc.perform(post("/api/assistant/estimate").with(user()).contentType(MediaType.APPLICATION_JSON).content(ESTIMATE_BODY))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message").value(message));
    }

    // --- P1.c.1 : thème et standing facultatifs ----------------------------------------------------------

    private static String planWith(String field, String value) {
        return """
                {"destinationId": 1, "startDate": "2027-01-10", "days": 3, "%s": "%s"}
                """.formatted(field, value);
    }

    private AssistantPlanRequest sentPlan() {
        ArgumentCaptor<AssistantPlanRequest> captor = ArgumentCaptor.forClass(AssistantPlanRequest.class);
        verify(assistantService).plan(eq(7L), captor.capture());
        return captor.getValue();
    }

    @ParameterizedTest
    @EnumSource(TravelTheme.class)
    void plan_acceptsTheSevenThemes(TravelTheme theme) throws Exception {
        when(assistantService.plan(eq(7L), any())).thenReturn(plan());

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content(planWith("theme", theme.name())))
                .andExpect(status().isOk());
        assertThat(sentPlan().theme()).isEqualTo(theme);
    }

    @ParameterizedTest
    @EnumSource(Standing.class)
    void plan_acceptsTheTwoStandings(Standing standing) throws Exception {
        when(assistantService.plan(eq(7L), any())).thenReturn(plan());

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content(planWith("standing", standing.name())))
                .andExpect(status().isOk());
        assertThat(sentPlan().standing()).isEqualTo(standing);
    }

    @ParameterizedTest
    @CsvSource({"theme,BEACH_RELAX", "standing,LUXURY", "theme,history_heritage"})
    void plan_unknownThemeOrStanding_returns400_withoutCallingTheService(String field, String value) throws Exception {
        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON)
                        .content(planWith(field, value)))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(assistantService);
    }

    @Test
    void plan_withoutThemeNorStanding_staysAccepted() throws Exception {
        when(assistantService.plan(eq(7L), any())).thenReturn(plan());

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON).content(PLAN_BODY))
                .andExpect(status().isOk());
        AssistantPlanRequest sent = sentPlan();
        assertThat(sent.theme()).isNull();
        assertThat(sent.standing()).isNull();
    }
}
