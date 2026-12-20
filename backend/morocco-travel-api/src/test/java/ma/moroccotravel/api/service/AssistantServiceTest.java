package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.AiDraftPlan;
import ma.moroccotravel.api.ai.AiProperties;
import ma.moroccotravel.api.ai.TravelPlanGenerator;
import ma.moroccotravel.api.dto.AssistantPlanRequest;
import ma.moroccotravel.api.dto.AssistantPlanResponse;
import ma.moroccotravel.api.dto.AssistantSaveRequest;
import ma.moroccotravel.api.dto.ItineraryItemRequest;
import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.MealType;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.entity.TravelerProfile;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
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
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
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

    private AssistantService service;

    private Accommodation riad;
    private Restaurant restaurant;
    private Activity excursion;

    @BeforeEach
    void setUp() {
        AiProperties properties = new AiProperties(true, "", "claude-opus-5-5", "medium", 16000, Duration.ofSeconds(120), 150);
        service = new AssistantService(generator, properties, destinationRepository, listingRepository,
                itineraryService, Clock.fixed(NOW, ZoneOffset.UTC));
        riad = Fixtures.accommodation(10L);
        riad.setPricePerNight(new BigDecimal("500"));
        restaurant = Fixtures.restaurant(11L);
        restaurant.setAveragePrice(new BigDecimal("150"));
        excursion = Fixtures.activity(12L);
        excursion.setPrice(new BigDecimal("200"));
    }

    private static AssistantPlanRequest request(LocalDate start, int days, Integer travelers, BigDecimal budget) {
        return new AssistantPlanRequest(1L, start, days, TravelerProfile.COUPLE, travelers, budget, null,
                "Nous aimons la cuisine locale");
    }

    private void configuredWithCatalog(Object... listings) {
        when(generator.isConfigured()).thenReturn(true);
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));
        when(listingRepository.findByDestinationIdAndStatusOrderByIdAsc(eq(1L), eq(ListingStatus.ACTIVE), any()))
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
    void plan_notConfigured_returns503_withoutCallingProviderOrDatabase() {
        when(generator.isConfigured()).thenReturn(false);

        assertThatThrownBy(() -> service.plan(request(START, 2, 2, null)))
                .isInstanceOf(ExternalServiceException.class)
                .hasMessageContaining("ANTHROPIC_API_KEY");
        verify(generator, never()).generate(anyString(), anyString());
        verifyNoInteractions(destinationRepository, listingRepository);
    }

    @Test
    void plan_pastStartDate_isRejected() {
        assertThatThrownBy(() -> service.plan(request(LocalDate.of(2026, 12, 18), 2, 2, null)))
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

        AssistantPlanResponse response = service.plan(request(START, 2, 2, new BigDecimal("1000")));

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

        AssistantPlanResponse response = service.plan(request(START, 1, null, null));

        assertThat(response.costComplete()).isFalse();
        assertThat(response.withinBudget()).isNull();
        assertThat(response.days().get(0).steps().get(0).estimatedCost()).isNull();
    }

    @Test
    void plan_needsInfo_returnsQuestionsOnly() {
        configuredWithCatalog(riad);
        when(generator.generate(anyString(), anyString())).thenReturn(new AiDraftPlan("NEEDS_INFO",
                List.of("Voyagez-vous avec des enfants ?"), "", "", List.of()));

        AssistantPlanResponse response = service.plan(request(START, 3, 2, null));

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

        AssistantPlanResponse response = service.plan(request(START, 2, 2, null));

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

        AssistantPlanResponse response = service.plan(request(START, 2, 1, null));

        assertThat(response.days().get(0).steps()).isEmpty();
        assertThat(response.warnings()).anyMatch(w -> w.contains("n'a pas lieu ce jour-là"));
    }

    @Test
    void save_createsItineraryThenAddsEachItem() {
        ItineraryRequest itinerary = new ItineraryRequest("Marrakech", null, START, START.plusDays(1),
                TravelerProfile.COUPLE, 2, null, 1L, null);
        ItineraryItemRequest first = new ItineraryItemRequest(null, 10L, START, LocalTime.of(15, 0), 60, null, null);
        ItineraryItemRequest second = new ItineraryItemRequest(null, 11L, START, LocalTime.of(20, 0), 90, MealType.DINNER, null);
        ItineraryResponse created = mock(ItineraryResponse.class);
        when(created.id()).thenReturn(40L);
        when(itineraryService.create(7L, itinerary)).thenReturn(created);
        when(itineraryService.addItem(eq(7L), eq(40L), any())).thenReturn(created);

        service.save(7L, new AssistantSaveRequest(itinerary, List.of(first, second)));

        var order = inOrder(itineraryService);
        order.verify(itineraryService).create(7L, itinerary);
        order.verify(itineraryService).addItem(7L, 40L, first);
        order.verify(itineraryService).addItem(7L, 40L, second);
    }
}
