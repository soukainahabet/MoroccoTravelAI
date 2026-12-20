package ma.moroccotravel.api.controller;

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

    @Autowired
    private MockMvc mockMvc;
    @MockitoBean
    private AssistantService assistantService;
    @MockitoBean
    private JwtUserAuthenticationConverter jwtConverter;

    private static RequestPostProcessor user() {
        return jwt().jwt(token -> token.subject("7")).authorities(new SimpleGrantedAuthority("ROLE_USER"));
    }

    @Test
    void endpoints_requireAuthentication() throws Exception {
        mockMvc.perform(get("/api/assistant/status")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/assistant/plan").contentType(MediaType.APPLICATION_JSON).content(PLAN_BODY))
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
        when(assistantService.plan(any())).thenReturn(new AssistantPlanResponse("PLAN", List.of(), "Résumé", "",
                null, LocalDate.of(2027, 1, 10), LocalDate.of(2027, 1, 12), 4, new BigDecimal("8000"),
                new BigDecimal("6000"), true, true, List.of(), List.of(), "Anthropic Claude", "claude-opus-5-5"));

        mockMvc.perform(post("/api/assistant/plan").with(user()).contentType(MediaType.APPLICATION_JSON).content(PLAN_BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PLAN"))
                .andExpect(jsonPath("$.withinBudget").value(true));
    }

    @Test
    void plan_providerUnavailable_returns503WithExplicitMessage() throws Exception {
        when(assistantService.plan(any())).thenThrow(new ExternalServiceException("L'assistant IA n'est pas configuré"));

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
}
