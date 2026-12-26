package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.AiDraftPlan;
import ma.moroccotravel.api.ai.AiProperties;
import ma.moroccotravel.api.ai.TravelPlanGenerator;
import ma.moroccotravel.api.dto.AssistantEstimateRequest;
import ma.moroccotravel.api.dto.AssistantPlanRequest;
import ma.moroccotravel.api.dto.AssistantPlanResponse;
import ma.moroccotravel.api.dto.AssistantSaveRequest;
import ma.moroccotravel.api.dto.BudgetBreakdownResponse;
import ma.moroccotravel.api.dto.ItineraryItemRequest;
import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.ItineraryItem;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.MealType;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.entity.Standing;
import ma.moroccotravel.api.entity.TravelTheme;
import ma.moroccotravel.api.entity.TravelerProfile;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.RateLimitExceededException;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AssistantServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-19T10:00:00Z");
    private static final LocalDate START = LocalDate.of(2027, 1, 10);

    @Mock
    private TravelPlanGenerator generator;
    @Mock
    private DestinationRepository destinationRepository;
    @Mock
    private ListingRepository listingRepository;
    @Mock
    private ItineraryService itineraryService;
    @Mock
    private AssistantRateLimiter rateLimiter;
    @Mock
    private ExchangeRateService exchangeRateService;

    private AssistantService service;

    private Accommodation riad;
    private Restaurant restaurant;
    private Activity excursion;

    @BeforeEach
    void setUp() {
        AiProperties properties = new AiProperties(true, "", "claude-opus-5-5", "medium", 16000, Duration.ofSeconds(120), 150);
        AssistantCatalogLoader catalogLoader = new AssistantCatalogLoader(properties, destinationRepository,
                listingRepository);
        service = new AssistantService(generator, catalogLoader, itineraryService, rateLimiter, exchangeRateService,
                Clock.fixed(NOW, ZoneOffset.UTC));
        riad = Fixtures.accommodation(10L);
        riad.setPricePerNight(new BigDecimal("500"));
        restaurant = Fixtures.restaurant(11L);
        restaurant.setAveragePrice(new BigDecimal("150"));
        excursion = Fixtures.activity(12L);
        excursion.setPrice(new BigDecimal("200"));
    }

    private static AssistantPlanRequest request(LocalDate start, int days, Integer travelers, BigDecimal budget) {
        return request(start, days, travelers, budget, null);
    }

    private static AssistantPlanRequest request(LocalDate start, int days, Integer travelers, BigDecimal budget,
                                                CurrencyCode currency) {
        return new AssistantPlanRequest(1L, start, days, TravelerProfile.COUPLE, travelers, budget, null,
                "Nous aimons la cuisine locale", currency, null, null);
    }

    private void configuredWithCatalog(Object... listings) {
        when(generator.isConfigured()).thenReturn(true);
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));
        when(listingRepository.findAssistantEligible(eq(1L), eq(ListingStatus.ACTIVE), eq(ListingType.EVENT), any(), any(), any()))
                .thenReturn(java.util.Arrays.stream(listings).map(l -> (ma.moroccotravel.api.entity.Listing) l).toList());
    }

    @Test
    void status_notConfigured_explainsServerConfiguration_withoutSecret() {
        when(generator.isConfigured()).thenReturn(false);
        when(generator.providerName()).thenReturn("Anthropic Claude");
        when(generator.model()).thenReturn("claude-opus-5-5");

        var status = service.status();

        assertThat(status.available()).isFalse();
        assertThat(status.message()).contains("ANTHROPIC_API_KEY");
    }

    @Test
    void status_geminiNotConfigured_namesGeminiVariable() {
        when(generator.isConfigured()).thenReturn(false);
        when(generator.providerName()).thenReturn("Google Gemini");
        when(generator.apiKeyVariable()).thenReturn("GEMINI_API_KEY");

        var status = service.status();

        assertThat(status.provider()).isEqualTo("Google Gemini");
        assertThat(status.message()).contains("GEMINI_API_KEY").doesNotContain("ANTHROPIC_API_KEY");
    }

    @Test
    void plan_notConfigured_returns503_withoutCallingProviderOrDatabase() {
        when(generator.isConfigured()).thenReturn(false);

        assertThatThrownBy(() -> service.plan(7L, request(START, 2, 2, null)))
                .isInstanceOf(ExternalServiceException.class)
                .hasMessageContaining("ANTHROPIC_API_KEY");
        verify(generator, never()).generate(anyString(), anyString());
        verifyNoInteractions(destinationRepository, listingRepository);
    }

    @Test
    void plan_pastStartDate_isRejected() {
        assertThatThrownBy(() -> service.plan(7L, request(LocalDate.of(2026, 12, 18), 2, 2, null)))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(generator);
    }

    @Test
    void plan_keepsOnlyCatalogListings_recomputesDatesAndCosts_andComparesBudget() {
        configuredWithCatalog(riad, restaurant, excursion);
        AiDraftPlan draft = new AiDraftPlan("PLAN", List.of(), "Séjour gourmand", "Rythme calme", List.of(
                new AiDraftPlan.Day(1, "Arrivée", List.of(
                        new AiDraftPlan.Step(10L, "15:00", 60, "NONE", "Installation"),
                        new AiDraftPlan.Step(99L, "17:00", 60, "NONE", "Inventé"),
                        new AiDraftPlan.Step(11L, "20:00", 90, "DINNER", "Dîner"))),
                new AiDraftPlan.Day(2, "Excursion", List.of(
                        new AiDraftPlan.Step(12L, "09:30", 5000, "LUNCH", "Vallée"))),
                new AiDraftPlan.Day(3, "Hors séjour", List.of(
                        new AiDraftPlan.Step(12L, "09:00", 60, "NONE", "x")))));
        when(generator.generate(anyString(), anyString())).thenReturn(draft);

        AssistantPlanResponse response = service.plan(7L, request(START, 2, 2, new BigDecimal("1000")));

        assertThat(response.status()).isEqualTo("PLAN");
        assertThat(response.days()).hasSize(2);
        assertThat(response.days().get(0).date()).isEqualTo(START);
        assertThat(response.days().get(1).date()).isEqualTo(START.plusDays(1));
        assertThat(response.days().get(0).steps()).extracting(AssistantPlanResponse.Step::listingId)
                .containsExactly(10L, 11L);
        AssistantPlanResponse.Step dinner = response.days().get(0).steps().get(1);
        assertThat(dinner.mealType()).isEqualTo(MealType.DINNER);
        assertThat(dinner.startTime()).isEqualTo(LocalTime.of(20, 0));
        assertThat(dinner.estimatedCost()).isEqualByComparingTo("300");
        AssistantPlanResponse.Step activity = response.days().get(1).steps().get(0);
        assertThat(activity.mealType()).isNull();
        assertThat(activity.durationMinutes()).isNull();
        assertThat(activity.estimatedCost()).isEqualByComparingTo("400");
        // 500 (1 nuit) + 300 (dîner x2) + 400 (activité x2)
        assertThat(response.estimatedTotal()).isEqualByComparingTo("1200");
        assertThat(response.costComplete()).isTrue();
        assertThat(response.withinBudget()).isFalse();
        assertThat(response.warnings()).anyMatch(w -> w.contains("hors du catalogue"));
        assertThat(response.warnings()).anyMatch(w -> w.contains("hors du séjour"));
    }

    @Test
    void plan_missingPrice_marksTotalIncomplete() {
        restaurant.setAveragePrice(null);
        configuredWithCatalog(restaurant);
        when(generator.generate(anyString(), anyString())).thenReturn(new AiDraftPlan("PLAN", List.of(), "", "",
                List.of(new AiDraftPlan.Day(1, "Jour", List.of(new AiDraftPlan.Step(11L, "12:30", 60, "LUNCH", ""))))));

        AssistantPlanResponse response = service.plan(7L, request(START, 1, null, null));

        assertThat(response.costComplete()).isFalse();
        assertThat(response.withinBudget()).isNull();
        assertThat(response.days().get(0).steps().get(0).estimatedCost()).isNull();
    }

    @Test
    void plan_needsInfo_returnsQuestionsOnly() {
        configuredWithCatalog(riad);
        when(generator.generate(anyString(), anyString())).thenReturn(new AiDraftPlan("NEEDS_INFO",
                List.of("Voyagez-vous avec des enfants ?"), "", "", List.of()));

        AssistantPlanResponse response = service.plan(7L, request(START, 3, 2, null));

        assertThat(response.status()).isEqualTo("NEEDS_INFO");
        assertThat(response.questions()).containsExactly("Voyagez-vous avec des enfants ?");
        assertThat(response.days()).isEmpty();
    }

    @Test
    void plan_promptContainsOnlyActiveCatalog_andEventsDuringTheStay() {
        Event during = new Event();
        during.setId(20L);
        during.setName("Festival");
        during.setEventCategory(EventCategory.values()[0]);
        during.setStartDate(START.plusDays(1));
        during.setEndDate(START.plusDays(1));
        Event after = new Event();
        after.setId(21L);
        after.setName("Plus tard");
        after.setEventCategory(EventCategory.values()[0]);
        after.setStartDate(START.plusDays(30));
        configuredWithCatalog(riad, during, after);
        when(generator.generate(anyString(), anyString()))
                .thenReturn(new AiDraftPlan("PLAN", List.of(), "", "", List.of()));

        AssistantPlanResponse response = service.plan(7L, request(START, 2, 2, null));

        ArgumentCaptor<String> prompt = ArgumentCaptor.forClass(String.class);
        verify(generator).generate(eq(AssistantService.SYSTEM_PROMPT), prompt.capture());
        assertThat(prompt.getValue()).contains("id=10", "500 MAD par nuit", "id=20", "<<<Nous aimons la cuisine locale>>>")
                .doesNotContain("id=21");
        assertThat(response.warnings()).anyMatch(w -> w.contains("aucune étape"));
    }

    @Test
    void plan_eventOnWrongDay_isRemoved() {
        Event festival = new Event();
        festival.setId(20L);
        festival.setName("Festival");
        festival.setEventCategory(EventCategory.values()[0]);
        festival.setStartDate(START.plusDays(1));
        configuredWithCatalog(festival);
        when(generator.generate(anyString(), anyString())).thenReturn(new AiDraftPlan("PLAN", List.of(), "", "",
                List.of(new AiDraftPlan.Day(1, "Jour 1", List.of(new AiDraftPlan.Step(20L, "18:00", 120, "NONE", ""))))));

        AssistantPlanResponse response = service.plan(7L, request(START, 2, 1, null));

        assertThat(response.days().get(0).steps()).isEmpty();
        assertThat(response.warnings()).anyMatch(w -> w.contains("n'a pas lieu ce jour-là"));
    }

    @Test
    void save_createsItineraryThenAddsAllItemsInOneBatch() {
        ItineraryRequest itinerary = new ItineraryRequest("Marrakech", null, START, START.plusDays(1),
                TravelerProfile.COUPLE, 2, null, 1L, null, null, null, null, null);
        ItineraryItemRequest first = new ItineraryItemRequest(null, 10L, START, LocalTime.of(15, 0), 60, null, null);
        ItineraryItemRequest second = new ItineraryItemRequest(null, 11L, START, LocalTime.of(20, 0), 90, MealType.DINNER, null);
        ItineraryResponse saved = mock(ItineraryResponse.class);
        // E-3 : itinéraire et étapes en une seule écriture transactionnelle (createWithItems), en dirhams : aucun taux.
        when(itineraryService.createWithItems(7L, itinerary, List.of(first, second), null)).thenReturn(saved);

        assertThat(service.save(7L, new AssistantSaveRequest(itinerary, List.of(first, second)))).isSameAs(saved);

        verify(itineraryService).createWithItems(7L, itinerary, List.of(first, second), null);
        verify(itineraryService, never()).create(any(), any(), any());
        verify(itineraryService, never()).addItems(any(), any(), any());
        verify(itineraryService, never()).addItem(any(), any(), any());
        verifyNoInteractions(exchangeRateService);
    }

    @Test
    void save_inEuros_rereadsTheRateAtSaveTime_thenWritesTheItineraryAndItsItemsOnce() {
        ItineraryRequest itinerary = new ItineraryRequest("Marrakech", null, START, START.plusDays(1),
                TravelerProfile.COUPLE, 2, new BigDecimal("900"), 1L, null, Optional.of(CurrencyCode.EUR), null, null, null);
        ItineraryItemRequest first = new ItineraryItemRequest(null, 10L, START, LocalTime.of(15, 0), 60, null, null);
        ExchangeRateService.Snapshot rate = new ExchangeRateService.Snapshot(CurrencyCode.EUR, new BigDecimal("0.090582"),
                LocalDate.of(2026, 12, 20), ExchangeRateService.SOURCE);
        ItineraryResponse saved = mock(ItineraryResponse.class);
        when(itineraryService.createWithItems(7L, itinerary, List.of(first), null))
                .thenThrow(new RateRequiredException(CurrencyCode.EUR));
        when(exchangeRateService.currentRate(CurrencyCode.EUR)).thenReturn(rate);
        when(itineraryService.createWithItems(7L, itinerary, List.of(first), rate)).thenReturn(saved);

        assertThat(service.save(7L, new AssistantSaveRequest(itinerary, List.of(first)))).isSameAs(saved);

        var order = inOrder(itineraryService, exchangeRateService);
        order.verify(itineraryService).createWithItems(7L, itinerary, List.of(first), null);
        order.verify(exchangeRateService).currentRate(CurrencyCode.EUR);
        order.verify(itineraryService).createWithItems(7L, itinerary, List.of(first), rate);
        verify(exchangeRateService, times(1)).currentRate(any());
    }

    @Test
    void save_rateUnavailable_isA503_andWritesNothing() {
        ItineraryRequest itinerary = new ItineraryRequest("Marrakech", null, START, START.plusDays(1),
                TravelerProfile.COUPLE, 2, new BigDecimal("900"), 1L, null, Optional.of(CurrencyCode.EUR), null, null, null);
        when(itineraryService.createWithItems(7L, itinerary, List.of(), null))
                .thenThrow(new RateRequiredException(CurrencyCode.EUR));
        when(exchangeRateService.currentRate(CurrencyCode.EUR)).thenThrow(new ExternalServiceException(
                "Taux de change indisponible pour le moment : réessayez plus tard ou choisissez le dirham (MAD)"));

        assertThatThrownBy(() -> service.save(7L, new AssistantSaveRequest(itinerary, List.of())))
                .isInstanceOf(ExternalServiceException.class);
        verify(itineraryService, times(1)).createWithItems(any(), any(), any(), any());
    }

    // --- Phase 4 P0 : budget unifié, contrôles de qualité, paramètres, quota, revérification -----------------

    private static AiDraftPlan.Step step(long listingId, String time, String meal) {
        return new AiDraftPlan.Step(listingId, time, 60, meal, "");
    }

    private static AiDraftPlan plan(AiDraftPlan.Day... days) {
        return new AiDraftPlan("PLAN", List.of(), "Résumé", "Raisons", List.of(days));
    }

    private static AiDraftPlan.Day day(int number, AiDraftPlan.Step... steps) {
        return new AiDraftPlan.Day(number, "Jour " + number, List.of(steps));
    }

    private static ItineraryItem item(long id, int position, Listing listing, LocalDate date) {
        ItineraryItem item = new ItineraryItem();
        item.setId(id);
        item.setPosition(position);
        item.setListing(listing);
        item.setVisitDate(date);
        return item;
    }

    private static List<String> codes(AssistantPlanResponse response) {
        return response.issues().stream().map(i -> i.code() + "@" + i.dayNumber()).toList();
    }

    @Test
    void plan_budget_isExactlyThePlannerBudget_forTheSameSteps() {
        configuredWithCatalog(riad, restaurant, excursion);
        when(generator.generate(anyString(), anyString())).thenReturn(plan(
                day(1, step(10L, "15:00", "NONE"), step(11L, "20:00", "DINNER")),
                day(2, step(12L, "09:00", "NONE"), step(11L, "13:00", "LUNCH")),
                day(3, step(12L, "10:00", "NONE"))));

        AssistantPlanResponse response = service.plan(7L, request(START, 3, 2, new BigDecimal("3000")));

        // Même étapes, mêmes dates, même ordre : le budget de l'itinéraire enregistré.
        BudgetCalculator.Result planner = BudgetCalculator.compute(new BigDecimal("3000"), START, START.plusDays(2), 2,
                List.of(item(1, 0, riad, START), item(2, 1, restaurant, START),
                        item(3, 2, excursion, START.plusDays(1)), item(4, 3, restaurant, START.plusDays(1)),
                        item(5, 4, excursion, START.plusDays(2))));
        assertThat(response.budgetBreakdown()).isEqualTo(planner.breakdown());
        // 2 nuits × 500 + 2 repas × 150 × 2 + 2 activités × 200 × 2 = 2400, enveloppes 40/30/30.
        assertThat(response.estimatedTotal()).isEqualByComparingTo("2400");
        assertThat(response.budgetBreakdown().envelopes()).extracting(e -> e.planned().toPlainString())
                .containsExactly("1200.00", "900.00", "900.00");
        assertThat(response.withinBudget()).isTrue();
        assertThat(response.days()).extracting(d -> d.estimatedCost().toPlainString())
                .containsExactly("800.00", "1200.00", "400.00");
        assertThat(response.days().get(0).steps().get(0).nightsCounted()).isEqualTo(2);
        assertThat(response.days().get(0).steps().get(0).estimatedCost()).isEqualByComparingTo("1000");
    }

    @Test
    void plan_accommodationOnFirstDay_paysEveryNight_onLastDay_paysNone() {
        configuredWithCatalog(riad, excursion);
        when(generator.generate(anyString(), anyString())).thenReturn(
                plan(day(1, step(10L, "15:00", null), step(12L, "17:00", null)),
                        day(2, step(12L, "09:00", null)), day(3, step(12L, "09:00", null))),
                plan(day(1, step(12L, "15:00", null)), day(2, step(12L, "09:00", null)),
                        day(3, step(10L, "09:00", null))));

        AssistantPlanResponse first = service.plan(7L, request(START, 3, 1, null));
        AssistantPlanResponse last = service.plan(7L, request(START, 3, 1, null));

        AssistantPlanResponse.Step firstRiad = first.days().get(0).steps().get(0);
        assertThat(firstRiad.nightsCounted()).isEqualTo(2);
        assertThat(firstRiad.estimatedCost()).isEqualByComparingTo("1000");
        assertThat(codes(first)).noneMatch(c -> c.startsWith("UNCOVERED_NIGHTS"));
        AssistantPlanResponse.Step lastRiad = last.days().get(2).steps().get(0);
        assertThat(lastRiad.nightsCounted()).isZero();
        assertThat(lastRiad.estimatedCost()).isEqualByComparingTo("0");
        assertThat(last.budgetBreakdown().warnings()).anyMatch(w -> w.contains("dernier jour"));
        assertThat(codes(last)).contains("UNCOVERED_NIGHTS@null");
        assertThat(last.complete()).isFalse();
    }

    @Test
    void plan_unknownPrices_areCountedAndFlagged_neverTakenFromTheAi() {
        riad.setPricePerNight(null);
        configuredWithCatalog(riad, excursion);
        when(generator.generate(anyString(), anyString())).thenReturn(plan(
                day(1, step(10L, "15:00", null), step(12L, "17:00", null)), day(2, step(12L, "10:00", null))));

        AssistantPlanResponse response = service.plan(7L, request(START, 2, 1, new BigDecimal("100")));

        assertThat(response.costComplete()).isFalse();
        assertThat(response.budgetBreakdown().unknownPriceCount()).isEqualTo(1);
        assertThat(response.days().get(0).steps().get(0).estimatedCost()).isNull();
        assertThat(response.days().get(0).steps().get(0).unitPrice()).isNull();
        assertThat(response.estimatedTotal()).isEqualByComparingTo("400");
        assertThat(response.withinBudget()).isFalse();
        assertThat(response.warnings()).anyMatch(w -> w.contains("incomplet"));
    }

    @Test
    void plan_missingAndEmptyDays_areReported_withoutRemovingValidSteps() {
        configuredWithCatalog(riad, restaurant, excursion);
        when(generator.generate(anyString(), anyString())).thenReturn(plan(
                day(1, step(10L, "15:00", null), step(12L, "17:00", null)),
                day(2, step(11L, "13:00", "LUNCH")),
                day(4)));

        AssistantPlanResponse response = service.plan(7L, request(START, 4, 1, null));

        assertThat(response.days()).extracting(AssistantPlanResponse.Day::dayNumber).containsExactly(1, 2, 3, 4);
        assertThat(response.days().get(2).steps()).isEmpty();
        assertThat(response.days().get(2).date()).isEqualTo(START.plusDays(2));
        assertThat(response.days().get(1).steps()).hasSize(1);
        assertThat(codes(response)).containsExactly("EMPTY_DAY@2", "MISSING_DAY@3", "EMPTY_DAY@4");
        assertThat(response.issues().get(0).message()).contains("aucune activité");
        assertThat(response.issues().get(2).message()).contains("aucune étape");
        assertThat(response.complete()).isFalse();
        assertThat(response.status()).isEqualTo("PLAN");
    }

    @Test
    void plan_nightsWithoutAccommodation_areReported() {
        configuredWithCatalog(riad, excursion);
        when(generator.generate(anyString(), anyString())).thenReturn(plan(
                day(1, step(12L, "10:00", null)), day(2, step(10L, "15:00", null), step(12L, "17:00", null)),
                day(3, step(12L, "10:00", null))));

        AssistantPlanResponse response = service.plan(7L, request(START, 3, 1, null));

        assertThat(codes(response)).contains("UNCOVERED_NIGHTS@1");
        AssistantPlanResponse.Issue issue = response.issues().stream()
                .filter(i -> i.code().equals("UNCOVERED_NIGHTS")).findFirst().orElseThrow();
        assertThat(issue.message()).contains("jour 1", "1 nuit sur 2");
        assertThat(response.days().get(1).steps().get(0).nightsCounted()).isEqualTo(1);
    }

    @Test
    void plan_duplicateActivities_areReported_andKept() {
        configuredWithCatalog(riad, restaurant, excursion);
        when(generator.generate(anyString(), anyString())).thenReturn(plan(
                day(1, step(10L, "15:00", null), step(12L, "17:00", null), step(11L, "20:00", "DINNER")),
                day(2, step(12L, "09:00", null), step(11L, "20:00", "DINNER"))));

        AssistantPlanResponse response = service.plan(7L, request(START, 2, 1, null));

        assertThat(codes(response)).containsExactly("DUPLICATE_ACTIVITY@null");
        assertThat(response.issues().getFirst().message()).contains(excursion.getName(), "2 fois", "jours 1, 2");
        assertThat(response.days()).allMatch(d -> d.steps().stream().anyMatch(s -> s.listingId() == 12L));
    }

    @Test
    void plan_completeProgramme_hasNoIssue_andEchoesTheParametersUsed() {
        Activity other = Fixtures.activity(13L);
        configuredWithCatalog(riad, restaurant, excursion, other);
        when(generator.generate(anyString(), anyString())).thenReturn(plan(
                day(1, step(10L, "15:00", null), step(12L, "17:00", null)),
                day(2, step(13L, "09:00", null), step(11L, "12:00", "LUNCH"))));
        AssistantPlanRequest request = request(START, 2, 3, new BigDecimal("5000"));

        AssistantPlanResponse response = service.plan(7L, request);

        assertThat(response.issues()).isEmpty();
        assertThat(response.complete()).isTrue();
        assertThat(response.parameters()).isEqualTo(request);
    }

    @Test
    void plan_quotaExceeded_returns429_beforeCallingTheProvider() {
        configuredWithCatalog(riad);
        doThrow(new RateLimitExceededException("Limite atteinte", Duration.ofMinutes(5))).when(rateLimiter).acquire(7L);

        assertThatThrownBy(() -> service.plan(7L, request(START, 2, 1, null)))
                .isInstanceOf(RateLimitExceededException.class);
        verify(generator, never()).generate(anyString(), anyString());
    }

    @Test
    void plan_countsTheCallForTheUser_beforeTheProviderCall_andNotForInvalidRequests() {
        configuredWithCatalog(riad);
        when(generator.generate(anyString(), anyString())).thenReturn(plan(day(1, step(10L, "15:00", null))));

        service.plan(7L, request(START, 1, 1, null));

        var order = inOrder(rateLimiter, generator);
        order.verify(rateLimiter).acquire(7L);
        order.verify(generator).generate(anyString(), anyString());
        assertThatThrownBy(() -> service.plan(8L, request(LocalDate.of(2026, 12, 18), 1, 1, null)))
                .isInstanceOf(InvalidRequestException.class);
        verify(rateLimiter, never()).acquire(8L);
    }

    @Test
    void estimate_rechecksAnEditedPlan_withoutAiNorQuota() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));
        when(listingRepository.findAssistantEligible(eq(1L), eq(ListingStatus.ACTIVE), eq(ListingType.EVENT), any(), any(), any()))
                .thenReturn(List.of(riad, restaurant, excursion));
        AssistantPlanRequest parameters = request(START, 2, 2, new BigDecimal("1000"));
        AssistantEstimateRequest edited = new AssistantEstimateRequest(parameters, "Résumé", "Raisons", List.of(
                new AssistantEstimateRequest.Day(1, "Arrivée", List.of(
                        new AssistantEstimateRequest.Step(10L, LocalTime.of(15, 0), 60, null, "Installation"),
                        new AssistantEstimateRequest.Step(11L, LocalTime.of(20, 0), 90, MealType.DINNER, null))),
                new AssistantEstimateRequest.Day(2, "Départ", List.of())));

        AssistantPlanResponse response = service.estimate(edited);

        // 1 nuit 500 + dîner 150 × 2 : l'activité retirée par le voyageur n'est plus comptée.
        assertThat(response.estimatedTotal()).isEqualByComparingTo("800");
        assertThat(response.withinBudget()).isTrue();
        assertThat(response.summary()).isEqualTo("Résumé");
        assertThat(response.days().get(0).steps()).extracting(AssistantPlanResponse.Step::listingId)
                .containsExactly(10L, 11L);
        assertThat(response.days().get(0).steps().get(1).mealType()).isEqualTo(MealType.DINNER);
        assertThat(response.days().get(0).steps().get(0).startTime()).isEqualTo(LocalTime.of(15, 0));
        assertThat(codes(response)).contains("EMPTY_DAY@1", "EMPTY_DAY@2");
        assertThat(response.parameters()).isEqualTo(parameters);
        verify(generator, never()).generate(anyString(), anyString());
        verifyNoInteractions(rateLimiter);
    }

    @Test
    void estimate_tooManySteps_isRejected_beforeReadingTheCatalog() {
        List<AssistantEstimateRequest.Step> steps = java.util.stream.IntStream.range(0, 30)
                .mapToObj(i -> new AssistantEstimateRequest.Step(12L, null, null, null, null)).toList();
        List<AssistantEstimateRequest.Day> days = java.util.stream.IntStream.rangeClosed(1, 4)
                .mapToObj(n -> new AssistantEstimateRequest.Day(n, "", steps)).toList();

        assertThatThrownBy(() -> service.estimate(new AssistantEstimateRequest(request(START, 4, 1, null), "", "", days)))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("100");
        verifyNoInteractions(destinationRepository, listingRepository);
    }

    @Test
    void plan_14Days_isVerifiedDayByDay_withThirteenNights() {
        configuredWithCatalog(riad, excursion);
        AiDraftPlan.Day[] days = java.util.stream.IntStream.rangeClosed(1, 14)
                .mapToObj(n -> n == 1 ? day(1, step(10L, "15:00", null), step(12L, "17:00", null))
                        : day(n, step(12L, "10:00", null)))
                .toArray(AiDraftPlan.Day[]::new);
        when(generator.generate(anyString(), anyString())).thenReturn(plan(days));

        AssistantPlanResponse response = service.plan(7L, request(START, 14, 1, null));

        assertThat(response.days()).hasSize(14);
        assertThat(response.endDate()).isEqualTo(START.plusDays(13));
        assertThat(response.days().getLast().date()).isEqualTo(START.plusDays(13));
        assertThat(response.budgetBreakdown().nightCount()).isEqualTo(13);
        assertThat(response.days().getFirst().steps().getFirst().nightsCounted()).isEqualTo(13);
        assertThat(codes(response)).noneMatch(c -> c.startsWith("MISSING_DAY") || c.startsWith("UNCOVERED_NIGHTS"));
    }

    // --- P1.b : devises (taux simulés, aucun appel réseau) ---------------------------------------------------

    /** Taux simulés, tous entre 0 et 1 comme l'exige {@link MoneyConverter}. */
    private static BigDecimal rateOf(CurrencyCode currency) {
        return new BigDecimal(switch (currency) {
            case EUR -> "0.090582";
            case USD -> "0.10764";
            case GBP -> "0.07931";
            case SAR -> "0.40381";
            case AED -> "0.39531";
            case MAD -> "1";
        });
    }

    private void rateAvailable(CurrencyCode currency) {
        when(exchangeRateService.currentRate(currency)).thenReturn(new ExchangeRateService.Snapshot(currency,
                rateOf(currency), LocalDate.of(2026, 12, 20), ExchangeRateService.SOURCE));
    }

    /** Riad (1 nuit) et excursion le jour 1, excursion le jour 2. */
    private AiDraftPlan twoDays() {
        return plan(day(1, step(10L, "15:00", null), step(12L, "17:00", null)), day(2, step(12L, "10:00", null)));
    }

    @Test
    void plan_inDirhams_explicitOrAbsent_neverAsksForARate() {
        configuredWithCatalog(riad, excursion);
        when(generator.generate(anyString(), anyString())).thenReturn(twoDays());

        AssistantPlanResponse absent = service.plan(7L, request(START, 2, 2, new BigDecimal("3000")));
        AssistantPlanResponse mad = service.plan(7L, request(START, 2, 2, new BigDecimal("3000"), CurrencyCode.MAD));

        verifyNoInteractions(exchangeRateService);
        for (AssistantPlanResponse response : List.of(absent, mad)) {
            assertThat(response.currency()).isEqualTo(CurrencyCode.MAD);
            assertThat(response.exchangeRate()).isNull();
            assertThat(response.exchangeRateDate()).isNull();
            assertThat(response.exchangeRateSource()).isNull();
            assertThat(response.budgetBreakdown().currency()).isEqualTo("MAD");
            assertThat(response.budget()).isEqualByComparingTo("3000");
            assertThat(response.days().getFirst().steps().getFirst().unitPrice()).isEqualByComparingTo("500");
        }
        assertThat(absent.parameters().currency()).isNull();
        assertThat(absent.budgetBreakdown()).isEqualTo(mad.budgetBreakdown());
    }

    @Test
    void plan_inEuros_convertsTheBudgetToDirhamsForTheAi_andAnswersInEurosRoundedToTheCent() {
        configuredWithCatalog(riad, excursion);
        rateAvailable(CurrencyCode.EUR);
        ArgumentCaptor<String> prompt = ArgumentCaptor.forClass(String.class);
        when(generator.generate(anyString(), prompt.capture())).thenReturn(twoDays());

        AssistantPlanResponse response = service.plan(7L, request(START, 2, 2, new BigDecimal("1000"), CurrencyCode.EUR));

        // 1 000 EUR ÷ 0,090582 = 11 039,72 MAD ; les prix du catalogue restent en MAD dans le prompt.
        assertThat(prompt.getValue()).contains("- Budget total du groupe : 11039.72 MAD (saisi : 1000 EUR)");
        assertThat(prompt.getValue()).contains("500 MAD par nuit");
        assertThat(response.currency()).isEqualTo(CurrencyCode.EUR);
        assertThat(response.exchangeRate()).isEqualByComparingTo("0.090582");
        assertThat(response.exchangeRateDate()).isEqualTo(LocalDate.of(2026, 12, 20));
        assertThat(response.exchangeRateSource()).isEqualTo(ExchangeRateService.SOURCE);
        assertThat(response.parameters().currency()).isEqualTo(CurrencyCode.EUR);
        assertThat(response.parameters().budget()).isEqualByComparingTo("1000");
        assertThat(response.budget()).isEqualByComparingTo("1000");

        BudgetBreakdownResponse breakdown = response.budgetBreakdown();
        assertThat(breakdown.currency()).isEqualTo("EUR");
        assertThat(breakdown.budget()).isEqualTo(new BigDecimal("1000.00"));
        assertThat(breakdown.envelopes()).extracting(e -> e.planned())
                .containsExactly(new BigDecimal("400.00"), new BigDecimal("300.00"), new BigDecimal("300.00"));
        // 500 MAD × 0,090582 = 45,291 → 45,29 EUR ; 200 MAD → 18,1164 → 18,12 EUR (HALF_UP au centime).
        AssistantPlanResponse.Step night = response.days().getFirst().steps().getFirst();
        AssistantPlanResponse.Step visit = response.days().getFirst().steps().get(1);
        assertThat(night.unitPrice()).isEqualTo(new BigDecimal("45.29"));
        assertThat(visit.unitPrice()).isEqualTo(new BigDecimal("18.12"));
        assertThat(response.estimatedTotal()).isEqualTo(breakdown.estimatedSpent());
        assertThat(response.days()).extracting(AssistantPlanResponse.Day::estimatedCost)
                .containsExactlyElementsOf(breakdown.daily().stream().map(d -> d.estimated().total()).toList());
        assertThat(response.days().getFirst().estimatedCost())
                .isEqualByComparingTo(night.estimatedCost().add(visit.estimatedCost()));
        verify(exchangeRateService).currentRate(CurrencyCode.EUR);
    }

    @ParameterizedTest
    @EnumSource(value = CurrencyCode.class, names = {"EUR", "USD", "GBP", "SAR", "AED"})
    void plan_inEachForeignCurrency_usesOneRateForTheWholePlan(CurrencyCode currency) {
        configuredWithCatalog(riad, excursion);
        rateAvailable(currency);
        when(generator.generate(anyString(), anyString())).thenReturn(twoDays());
        MoneyConverter money = new MoneyConverter(currency, rateOf(currency));

        AssistantPlanResponse response = service.plan(7L, request(START, 2, 2, new BigDecimal("1500.50"), currency));

        verify(exchangeRateService, times(1)).currentRate(currency);
        verifyNoMoreInteractions(exchangeRateService);
        assertThat(response.currency()).isEqualTo(currency);
        assertThat(response.budgetBreakdown().currency()).isEqualTo(currency.name());
        // Aller-retour exact : le budget saisi est retrouvé au centime.
        assertThat(response.budgetBreakdown().budget()).isEqualTo(money.fromMad(money.toMad(new BigDecimal("1500.50"))));
        assertThat(response.budgetBreakdown().budget()).isEqualByComparingTo("1500.50");
        assertThat(response.budgetBreakdown().envelopes()).extracting(e -> e.planned())
                .containsExactly(new BigDecimal("600.20"), new BigDecimal("450.15"), new BigDecimal("450.15"));
        assertThat(response.days().getFirst().steps().getFirst().unitPrice()).isEqualTo(money.fromMad(new BigDecimal("500")));
        assertThat(response.days().getFirst().steps().get(1).unitPrice()).isEqualTo(money.fromMad(new BigDecimal("200")));
        assertThat(response.days().getFirst().steps()).allSatisfy(s -> assertThat(s.estimatedCost().scale()).isEqualTo(2));
    }

    @Test
    void plan_rateUnavailable_returns503_beforeTheQuota_theCatalogAndTheAi() {
        when(generator.isConfigured()).thenReturn(true);
        when(exchangeRateService.currentRate(CurrencyCode.GBP)).thenThrow(new ExternalServiceException(
                "Taux de change indisponible pour le moment : réessayez plus tard ou choisissez le dirham (MAD)"));

        assertThatThrownBy(() -> service.plan(7L, request(START, 2, 2, new BigDecimal("800"), CurrencyCode.GBP)))
                .isInstanceOf(ExternalServiceException.class)
                .hasMessageContaining("choisissez le dirham (MAD)");
        verifyNoInteractions(rateLimiter, destinationRepository, listingRepository);
        verify(generator, never()).generate(anyString(), anyString());
    }

    @Test
    void plan_budgetTooHighOnceConvertedToDirhams_isRejected_withoutQuotaNorAi() {
        when(generator.isConfigured()).thenReturn(true);
        rateAvailable(CurrencyCode.EUR);

        // 1 000 000 000 EUR ÷ 0,090582 ≈ 11 milliards de MAD > 9 999 999 999,99 (plafond des itinéraires).
        assertThatThrownBy(() -> service.plan(7L, request(START, 2, 2, new BigDecimal("1000000000"), CurrencyCode.EUR)))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Le budget est trop élevé une fois converti en dirhams");
        verifyNoInteractions(rateLimiter, destinationRepository, listingRepository);
        verify(generator, never()).generate(anyString(), anyString());
    }

    @Test
    void estimate_inEuros_readsOneCurrentRate_andKeepsTheParametersAndTheirCurrency() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));
        when(listingRepository.findAssistantEligible(eq(1L), eq(ListingStatus.ACTIVE), eq(ListingType.EVENT), any(), any(), any()))
                .thenReturn(List.of(riad, excursion));
        rateAvailable(CurrencyCode.EUR);
        AssistantPlanRequest parameters = request(START, 2, 2, new BigDecimal("1000"), CurrencyCode.EUR);
        AssistantEstimateRequest edited = new AssistantEstimateRequest(parameters, "Résumé", "", List.of(
                new AssistantEstimateRequest.Day(1, "Arrivée", List.of(
                        new AssistantEstimateRequest.Step(10L, LocalTime.of(15, 0), 60, null, null),
                        new AssistantEstimateRequest.Step(12L, LocalTime.of(17, 0), 60, null, null))),
                new AssistantEstimateRequest.Day(2, "Visite", List.of(
                        new AssistantEstimateRequest.Step(12L, LocalTime.of(10, 0), 60, null, null)))));

        AssistantPlanResponse response = service.estimate(edited);

        verify(exchangeRateService, times(1)).currentRate(CurrencyCode.EUR);
        verifyNoInteractions(rateLimiter);
        verify(generator, never()).generate(anyString(), anyString());
        assertThat(response.parameters()).isEqualTo(parameters);
        assertThat(response.currency()).isEqualTo(CurrencyCode.EUR);
        assertThat(response.exchangeRate()).isEqualByComparingTo("0.090582");
        assertThat(response.budgetBreakdown().currency()).isEqualTo("EUR");
        assertThat(response.days().getFirst().steps().getFirst().unitPrice()).isEqualTo(new BigDecimal("45.29"));
    }

    @Test
    void estimate_budgetTooHighOnceConverted_orRateUnavailable_isRefusedLikeTheGeneration() {
        when(exchangeRateService.currentRate(CurrencyCode.AED)).thenThrow(new ExternalServiceException("indisponible"));
        rateAvailable(CurrencyCode.EUR);
        List<AssistantEstimateRequest.Day> days = List.of(new AssistantEstimateRequest.Day(1, "Jour", List.of()));

        assertThatThrownBy(() -> service.estimate(new AssistantEstimateRequest(
                request(START, 1, 1, new BigDecimal("100"), CurrencyCode.AED), "", "", days)))
                .isInstanceOf(ExternalServiceException.class);
        assertThatThrownBy(() -> service.estimate(new AssistantEstimateRequest(
                request(START, 1, 1, new BigDecimal("1000000000"), CurrencyCode.EUR), "", "", days)))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Le budget est trop élevé une fois converti en dirhams");
        verifyNoInteractions(destinationRepository, listingRepository);
    }

    // --- P1.c.1 : thème et standing transmis à l'IA et conservés -----------------------------------------

    private static AssistantPlanRequest themed(TravelTheme theme, Standing standing) {
        return new AssistantPlanRequest(1L, START, 2, TravelerProfile.COUPLE, 2, new BigDecimal("3000"), null,
                "Nous aimons la cuisine locale", null, theme, standing);
    }

    /** Prompts envoyés à l'IA, dans l'ordre des appels. */
    private List<String> prompts(int calls) {
        ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
        verify(generator, times(calls)).generate(anyString(), captor.capture());
        return captor.getAllValues();
    }

    private static final String NOTE =
            "Ces critères orientent le choix sans exclure d'autres services ; n'invente aucune caractéristique absente du catalogue.";

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "COMPLETE_EXPERIENCE|- Thème : expérience complète (varier hébergement, restaurants, activités et événements)",
            "HISTORY_HERITAGE|- Thème : histoire et patrimoine (privilégier monuments, sites culturels et musées ; ensuite visites guidées, moussems et expositions)",
            "CULINARY_SAFARI|- Thème : safari culinaire (privilégier les restaurants ; ensuite festivals et foires)",
            "CULTURE_CRAFT|- Thème : culture et artisanat (ateliers, sites culturels, musées, visites guidées, festivals, moussems, expositions, concerts et foires)",
            "NATURE_HIKING|- Thème : nature et randonnée (privilégier les activités nature ; ensuite aventure, excursions et événements sportifs)",
            "SAHARA_DESERT|- Thème : Sahara et désert (privilégier les camps du désert ; ensuite aventure et excursions)",
            "LUXURY_SPA|- Thème : luxe et spa (privilégier le bien-être ; ensuite hébergements 5 étoiles et restaurants de gamme EXPENSIVE ou LUXURY)",
    })
    void plan_withATheme_addsItsExactLineAndTheCommonNote(TravelTheme theme, String line) {
        configuredWithCatalog(riad, excursion);
        when(generator.generate(anyString(), anyString())).thenReturn(twoDays());

        service.plan(7L, themed(theme, null));

        String prompt = prompts(1).getFirst();
        assertThat(prompt).contains(line + "\n" + NOTE + "\n");
        assertThat(prompt).doesNotContain("- Standing :");
        assertThat(prompt.split("- Thème :", -1)).hasSize(2);
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "LUXURY_RIAD|- Standing : riad de luxe (privilégier un riad, le mieux classé d'après les étoiles indiquées au catalogue)",
            "STANDARD|- Standing : standard (aucun critère particulier d'hébergement)",
    })
    void plan_withAStanding_addsItsExactLineAndTheCommonNote(Standing standing, String line) {
        configuredWithCatalog(riad, excursion);
        when(generator.generate(anyString(), anyString())).thenReturn(twoDays());

        service.plan(7L, themed(null, standing));

        String prompt = prompts(1).getFirst();
        assertThat(prompt).contains(line + "\n" + NOTE + "\n");
        assertThat(prompt).doesNotContain("- Thème :");
    }

    @Test
    void plan_withThemeAndStanding_addsBothLinesThenTheNoteOnce() {
        configuredWithCatalog(riad, excursion);
        when(generator.generate(anyString(), anyString())).thenReturn(twoDays());

        service.plan(7L, themed(TravelTheme.CULINARY_SAFARI, Standing.LUXURY_RIAD));

        String prompt = prompts(1).getFirst();
        assertThat(prompt).contains("- Thème : safari culinaire (privilégier les restaurants ; ensuite festivals et foires)\n"
                + "- Standing : riad de luxe (privilégier un riad, le mieux classé d'après les étoiles indiquées au catalogue)\n"
                + NOTE + "\n");
        assertThat(prompt.split(java.util.regex.Pattern.quote(NOTE), -1)).hasSize(2);
    }

    @Test
    void plan_withoutThemeNorStanding_keepsThePromptExactlyAsBefore() {
        configuredWithCatalog(riad, excursion);
        when(generator.generate(anyString(), anyString())).thenReturn(twoDays());

        service.plan(7L, themed(null, null));
        service.plan(7L, themed(TravelTheme.HISTORY_HERITAGE, Standing.STANDARD));

        List<String> prompts = prompts(2);
        String plain = prompts.getFirst();
        assertThat(plain).doesNotContain("Thème").doesNotContain("Standing").doesNotContain("Ces critères");
        // Le prompt avec thème et standing = le prompt d'avant + exactement les trois lignes ajoutées.
        String withoutAdditions = prompts.get(1)
                .replace("- Thème : " + AssistantService.themeLine(TravelTheme.HISTORY_HERITAGE) + "\n", "")
                .replace("- Standing : " + AssistantService.standingLine(Standing.STANDARD) + "\n", "")
                .replace(NOTE + "\n", "");
        assertThat(withoutAdditions).isEqualTo(plain);
    }

    @Test
    void plan_keepsThemeAndStandingInItsParameters_withCurrencyAnd14Days() {
        configuredWithCatalog(riad, excursion);
        rateAvailable(CurrencyCode.EUR);
        when(generator.generate(anyString(), anyString())).thenReturn(twoDays());
        AssistantPlanRequest request = new AssistantPlanRequest(1L, START, 14, TravelerProfile.COUPLE, 2,
                new BigDecimal("1000"), null, null, CurrencyCode.EUR, TravelTheme.SAHARA_DESERT, Standing.LUXURY_RIAD);

        AssistantPlanResponse response = service.plan(7L, request);

        assertThat(response.parameters()).isEqualTo(request);
        assertThat(response.parameters().theme()).isEqualTo(TravelTheme.SAHARA_DESERT);
        assertThat(response.parameters().standing()).isEqualTo(Standing.LUXURY_RIAD);
        assertThat(response.days()).hasSize(14);
        assertThat(response.currency()).isEqualTo(CurrencyCode.EUR);
        assertThat(response.budgetBreakdown().budget()).isEqualTo(new BigDecimal("1000.00"));
    }

    @Test
    void estimate_keepsThemeAndStanding_withoutCallingTheAiNorTheQuota() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));
        when(listingRepository.findAssistantEligible(eq(1L), eq(ListingStatus.ACTIVE), eq(ListingType.EVENT), any(), any(), any()))
                .thenReturn(List.of(riad, excursion));
        AssistantPlanRequest parameters = themed(TravelTheme.NATURE_HIKING, Standing.STANDARD);

        AssistantPlanResponse response = service.estimate(new AssistantEstimateRequest(parameters, "", "", List.of(
                new AssistantEstimateRequest.Day(1, "Arrivée", List.of(
                        new AssistantEstimateRequest.Step(12L, LocalTime.of(10, 0), 60, null, null))))));

        assertThat(response.parameters()).isEqualTo(parameters);
        assertThat(response.parameters().theme()).isEqualTo(TravelTheme.NATURE_HIKING);
        assertThat(response.parameters().standing()).isEqualTo(Standing.STANDARD);
        verify(generator, never()).generate(anyString(), anyString());
        verifyNoInteractions(rateLimiter, exchangeRateService);
    }

    // --- P1.c.2 : 150 services retenus pour l'IA, tous les éligibles pour /estimate ------------------------

    private static Object[] excursions(int count) {
        return java.util.stream.LongStream.rangeClosed(1, count).mapToObj(Fixtures::activity).toArray();
    }

    @Test
    void plan_withoutThemeNorStanding_sendsTheFirst150ServicesById_toTheAi() {
        configuredWithCatalog(excursions(151));
        when(generator.generate(anyString(), anyString())).thenReturn(plan(day(1, step(1L, "10:00", null))));

        service.plan(7L, request(START, 2, 1, null));

        String prompt = prompts(1).getFirst();
        assertThat(prompt).contains("- id=1 |").contains("- id=150 |").doesNotContain("- id=151 |");
        assertThat(prompt.indexOf("- id=2 |")).isLessThan(prompt.indexOf("- id=150 |"));
    }

    @Test
    void plan_withATheme_sendsTheRanked150ServicesToTheAi_stillListedById() {
        Object[] listings = excursions(151);
        ((Activity) listings[150]).setActivityCategory(ma.moroccotravel.api.entity.ActivityCategory.MUSEUM);
        configuredWithCatalog(listings);
        when(generator.generate(anyString(), anyString())).thenReturn(plan(day(1, step(151L, "10:00", null))));

        AssistantPlanResponse response = service.plan(7L, themed(TravelTheme.HISTORY_HERITAGE, null));

        String prompt = prompts(1).getFirst();
        // Musée (score 3) retenu, puis les excursions 1 à 149 : la 150 cède sa place.
        assertThat(prompt).contains("- id=151 |").contains("- id=149 |").doesNotContain("- id=150 |");
        assertThat(prompt.indexOf("- id=149 |")).isLessThan(prompt.indexOf("- id=151 |"));
        assertThat(response.days().getFirst().steps()).extracting(AssistantPlanResponse.Step::listingId).containsExactly(151L);
    }

    @Test
    void plan_rejectsAServiceTheAiDidNotSee_evenIfEligible() {
        configuredWithCatalog(excursions(151));
        when(generator.generate(anyString(), anyString())).thenReturn(plan(day(1, step(151L, "10:00", null))));

        AssistantPlanResponse response = service.plan(7L, request(START, 2, 1, null));

        assertThat(response.days().getFirst().steps()).isEmpty();
        assertThat(response.warnings()).anyMatch(w -> w.contains("hors du catalogue"));
    }

    @Test
    void estimate_acceptsAnEligibleServiceBeyondThe150RetainedForTheGeneration() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));
        when(listingRepository.findAssistantEligible(eq(1L), eq(ListingStatus.ACTIVE), eq(ListingType.EVENT), any(), any(), any()))
                .thenReturn(java.util.Arrays.stream(excursions(151)).map(l -> (ma.moroccotravel.api.entity.Listing) l).toList());

        AssistantPlanResponse response = service.estimate(new AssistantEstimateRequest(request(START, 1, 1, null), "", "",
                List.of(new AssistantEstimateRequest.Day(1, "Jour", List.of(
                        new AssistantEstimateRequest.Step(151L, LocalTime.of(10, 0), 60, null, null))))));

        assertThat(response.days().getFirst().steps()).extracting(AssistantPlanResponse.Step::listingId).containsExactly(151L);
        assertThat(response.warnings()).noneMatch(w -> w.contains("hors du catalogue"));
        verify(generator, never()).generate(anyString(), anyString());
    }

    // --- P1.c.3 : informations non bloquantes (advisories) -----------------------------------------------------

    private static AssistantPlanRequest withPreferences(java.util.Set<ma.moroccotravel.api.entity.ActivityCategory> preferences) {
        return new AssistantPlanRequest(1L, START, 2, TravelerProfile.COUPLE, 2, new BigDecimal("3000"), preferences,
                "Nous aimons la cuisine locale", null, null, null);
    }

    @Test
    void plan_151EligibleServices_addsCatalogTruncated_withoutChangingWarningsIssuesOrComplete() {
        configuredWithCatalog(excursions(150));
        when(generator.generate(anyString(), anyString())).thenReturn(plan(day(1, step(1L, "10:00", null))));
        AssistantPlanResponse reference = service.plan(7L, request(START, 2, 1, null));

        configuredWithCatalog(excursions(151));
        AssistantPlanResponse response = service.plan(7L, request(START, 2, 1, null));

        assertThat(reference.advisories()).isEmpty();
        assertThat(response.advisories()).extracting(AssistantPlanResponse.Advisory::code)
                .containsExactly("CATALOG_TRUNCATED");
        assertThat(response.advisories().getFirst().message()).contains("150 des 151");
        assertThat(response.warnings()).isEqualTo(reference.warnings());
        assertThat(response.issues()).isEqualTo(reference.issues());
        assertThat(response.complete()).isEqualTo(reference.complete());
        assertThat(response.estimatedTotal()).isEqualByComparingTo(reference.estimatedTotal());
    }

    @Test
    void plan_missingPreference_addsPreferenceUnavailable_andIsNeverBlocking() {
        configuredWithCatalog(excursions(3));
        when(generator.generate(anyString(), anyString())).thenReturn(plan(day(1, step(1L, "10:00", null))));

        AssistantPlanResponse response = service.plan(7L, withPreferences(java.util.Set.of(
                ma.moroccotravel.api.entity.ActivityCategory.MUSEUM, ma.moroccotravel.api.entity.ActivityCategory.EXCURSION)));

        assertThat(response.status()).isEqualTo("PLAN");
        assertThat(response.days().getFirst().steps()).hasSize(1);
        assertThat(response.advisories()).containsExactly(new AssistantPlanResponse.Advisory("PREFERENCE_UNAVAILABLE",
                "Aucune activité Musée n'est disponible pour votre séjour à cette destination."));
    }

    @Test
    void needsInfo_hasNoAdvisory_evenWhenTheCatalogIsTruncated() {
        configuredWithCatalog(excursions(151));
        when(generator.generate(anyString(), anyString())).thenReturn(new AiDraftPlan("NEEDS_INFO",
                List.of("Quel budget ?"), "", "", List.of()));

        AssistantPlanResponse response = service.plan(7L, withPreferences(java.util.Set.of(
                ma.moroccotravel.api.entity.ActivityCategory.MUSEUM)));

        assertThat(response.status()).isEqualTo("NEEDS_INFO");
        assertThat(response.advisories()).isNotNull().isEmpty();
    }

    @Test
    void estimate_recomputesTheSameAdvisoriesFromTheCurrentCatalog() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));
        when(listingRepository.findAssistantEligible(eq(1L), eq(ListingStatus.ACTIVE), eq(ListingType.EVENT), any(), any(), any()))
                .thenReturn(java.util.Arrays.stream(excursions(151)).map(l -> (ma.moroccotravel.api.entity.Listing) l).toList());
        AssistantPlanRequest parameters = withPreferences(java.util.Set.of(ma.moroccotravel.api.entity.ActivityCategory.NATURE));

        AssistantPlanResponse response = service.estimate(new AssistantEstimateRequest(parameters, "", "",
                List.of(new AssistantEstimateRequest.Day(1, "Jour", List.of(
                        new AssistantEstimateRequest.Step(151L, LocalTime.of(10, 0), 60, null, null))))));

        assertThat(response.advisories()).extracting(AssistantPlanResponse.Advisory::code)
                .containsExactly("CATALOG_TRUNCATED", "PREFERENCE_UNAVAILABLE");
        assertThat(response.days().getFirst().steps()).extracting(AssistantPlanResponse.Step::listingId).containsExactly(151L);
        verify(generator, never()).generate(anyString(), anyString());
    }
}
