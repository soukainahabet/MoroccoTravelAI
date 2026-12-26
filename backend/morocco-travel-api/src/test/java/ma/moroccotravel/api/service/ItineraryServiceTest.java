package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.ItineraryItemRequest;
import ma.moroccotravel.api.dto.ItineraryItemResponse;
import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.dto.PriceUnit;
import ma.moroccotravel.api.dto.ReorderItemsRequest;
import ma.moroccotravel.api.dto.TargetSummary;
import ma.moroccotravel.api.dto.TargetType;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Itinerary;
import ma.moroccotravel.api.entity.ItineraryItem;
import ma.moroccotravel.api.entity.ItineraryStop;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.MealType;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.entity.Standing;
import ma.moroccotravel.api.entity.TravelTheme;
import ma.moroccotravel.api.entity.TravelerProfile;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.ItineraryItemRepository;
import ma.moroccotravel.api.repository.ItineraryRepository;
import ma.moroccotravel.api.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Itinéraires : propriétaire, dates, ordre des étapes. */
@ExtendWith(MockitoExtension.class)
class ItineraryServiceTest {

    private static final LocalDate START = LocalDate.of(2027, 3, 1);
    private static final LocalDate END = LocalDate.of(2027, 3, 5);

    @Mock
    private ItineraryRepository itineraryRepository;
    @Mock
    private ItineraryItemRepository itemRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private TargetResolver targetResolver;
    @Mock
    private ExchangeRateService exchangeRateService;

    private ItineraryService service;
    /**
     * Création et modification comme le contrôleur les fait (E-3) : taux éventuel obtenu par {@link ItineraryCommandService}
     * hors transaction, puis écriture par le vrai {@link ItineraryService}.
     */
    private ItineraryCommandService commands;

    @BeforeEach
    void setUp() {
        service = new ItineraryService(itineraryRepository, itemRepository, userRepository, targetResolver,
                new TargetMapper());
        commands = new ItineraryCommandService(service, exchangeRateService);
    }

    private static Itinerary itinerary(int itemCount) {
        Itinerary itinerary = new Itinerary();
        itinerary.setId(10L);
        itinerary.setUser(Fixtures.user(7L));
        itinerary.setTitle("Circuit");
        itinerary.setStartDate(START);
        itinerary.setEndDate(END);
        for (int i = 0; i < itemCount; i++) {
            ItineraryItem item = new ItineraryItem();
            item.setId(100L + i);
            item.setItinerary(itinerary);
            item.setPosition(i);
            item.setDestination(Fixtures.destination(1L));
            itinerary.getItems().add(item);
        }
        return itinerary;
    }

    private static ItineraryRequest request(LocalDate start, LocalDate end) {
        return new ItineraryRequest("Circuit", null, start, end, null, null, null, null, null, null, null, null, null);
    }

    private static ItineraryRequest plannerRequest(TravelerProfile profile, Integer count, Set<ActivityCategory> preferences) {
        return new ItineraryRequest("Séjour", "Notes", START, END, profile, count, new BigDecimal("6000.00"), 3L,
                preferences, null, null, null, null);
    }

    private void owned(Itinerary itinerary) {
        when(itineraryRepository.findByIdAndUserId(10L, 7L)).thenReturn(Optional.of(itinerary));
    }

    @Test
    void create_refusesEndBeforeStart() {
        assertThatThrownBy(() -> commands.create(7L, request(END, START)))
                .isInstanceOf(InvalidRequestException.class);
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void create_refusesBeyondMaximumPerUser() {
        when(itineraryRepository.countByUserId(7L)).thenReturn((long) ItineraryService.MAX_ITINERARIES_PER_USER);

        assertThatThrownBy(() -> commands.create(7L, request(null, null)))
                .isInstanceOf(OperationNotAllowedException.class);
    }

    @Test
    void anyOperationOnAnotherUsersItinerary_isNotFound() {
        when(itineraryRepository.findByIdAndUserId(10L, 99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.findMine(99L, 10L)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void addItem_appendsAtLastPosition() {
        Itinerary itinerary = itinerary(2);
        owned(itinerary);
        ItineraryItemRequest request = new ItineraryItemRequest(1L, null, START.plusDays(1), null, 90, null, "  Visite  ");
        when(targetResolver.resolve(request)).thenReturn(new Target(Fixtures.destination(1L), null));
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);
        when(itemRepository.findByItineraryIdOrderByPositionAscIdAsc(10L)).thenReturn(itinerary.getItems());

        service.addItem(7L, 10L, request);

        ItineraryItem added = itinerary.getItems().get(2);
        assertThat(added.getPosition()).isEqualTo(2);
        assertThat(added.getNotes()).isEqualTo("Visite");
    }

    @Test
    void addItems_appendsInOrder_withOneSaveAndOneBudget() {
        Itinerary itinerary = itinerary(1);
        owned(itinerary);
        ItineraryItemRequest first = new ItineraryItemRequest(1L, null, START, null, 60, null, "Un");
        ItineraryItemRequest second = new ItineraryItemRequest(1L, null, START.plusDays(1), null, 90, null, "Deux");
        when(targetResolver.resolve(any())).thenReturn(new Target(Fixtures.destination(1L), null));
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);
        when(itemRepository.findByItineraryIdOrderByPositionAscIdAsc(10L)).thenReturn(itinerary.getItems());

        service.addItems(7L, 10L, List.of(first, second));

        assertThat(itinerary.getItems()).extracting(ItineraryItem::getPosition).containsExactly(0, 1, 2);
        assertThat(itinerary.getItems()).extracting(ItineraryItem::getNotes).endsWith("Un", "Deux");
        verify(itineraryRepository, times(1)).saveAndFlush(itinerary);
        verify(itemRepository, times(1)).findByItineraryIdOrderByPositionAscIdAsc(10L);
    }

    @Test
    void addItems_oneInvalidStep_rejectsAll_beforeAnyWrite() {
        Itinerary itinerary = itinerary(0);
        owned(itinerary);
        ItineraryItemRequest valid = new ItineraryItemRequest(1L, null, START, null, null, null, null);
        ItineraryItemRequest outside = new ItineraryItemRequest(1L, null, END.plusDays(1), null, null, null, null);
        when(targetResolver.resolve(any())).thenReturn(new Target(Fixtures.destination(1L), null));

        assertThatThrownBy(() -> service.addItems(7L, 10L, List.of(valid, outside)))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("en dehors des dates");
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void addItems_beyondTheMaximum_isRefused() {
        Itinerary itinerary = itinerary(99);
        owned(itinerary);
        ItineraryItemRequest step = new ItineraryItemRequest(1L, null, START, null, null, null, null);

        assertThatThrownBy(() -> service.addItems(7L, 10L, List.of(step, step)))
                .isInstanceOf(OperationNotAllowedException.class)
                .hasMessageContaining("100");
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void addItem_refusesVisitDateOutsideItinerary() {
        owned(itinerary(0));
        ItineraryItemRequest request = new ItineraryItemRequest(1L, null, END.plusDays(1), null, null, null, null);
        when(targetResolver.resolve(request)).thenReturn(new Target(Fixtures.destination(1L), null));

        assertThatThrownBy(() -> service.addItem(7L, 10L, request))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("en dehors des dates");
    }

    @Test
    void update_refusesNewDatesExcludingExistingVisits() {
        Itinerary itinerary = itinerary(1);
        itinerary.getItems().getFirst().setVisitDate(END);
        owned(itinerary);

        assertThatThrownBy(() -> commands.update(7L, 10L,
                request(START, END.minusDays(1))))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void reorder_appliesNewPositions() {
        Itinerary itinerary = itinerary(3);
        owned(itinerary);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);
        when(itemRepository.findByItineraryIdOrderByPositionAscIdAsc(10L)).thenReturn(List.of());

        service.reorderItems(7L, 10L, new ReorderItemsRequest(List.of(102L, 100L, 101L)));

        assertThat(itinerary.getItems()).extracting(ItineraryItem::getId, ItineraryItem::getPosition)
                .containsExactlyInAnyOrder(
                        tuple(102L, 0),
                        tuple(100L, 1),
                        tuple(101L, 2));
    }

    @Test
    void reorder_refusesIncompleteOrForeignIds() {
        owned(itinerary(3));

        assertThatThrownBy(() -> service.reorderItems(7L, 10L, new ReorderItemsRequest(List.of(100L, 101L))))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> service.reorderItems(7L, 10L,
                new ReorderItemsRequest(List.of(100L, 101L, 999L))))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void removeItem_renumbersRemainingItemsWithoutGap() {
        Itinerary itinerary = itinerary(3);
        owned(itinerary);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);
        when(itemRepository.findByItineraryIdOrderByPositionAscIdAsc(10L)).thenReturn(List.of());

        service.removeItem(7L, 10L, 100L);

        assertThat(itinerary.getItems()).extracting(ItineraryItem::getId).containsExactly(101L, 102L);
        assertThat(itinerary.getItems()).extracting(ItineraryItem::getPosition).containsExactly(0, 1);
    }

    @Test
    void removeItem_unknownItem_isNotFound() {
        owned(itinerary(1));

        assertThatThrownBy(() -> service.removeItem(7L, 10L, 555L)).isInstanceOf(ResourceNotFoundException.class);
    }

    // ---------- Planificateur de voyage (V11) ----------

    @Test
    void create_storesPlannerFields() {
        Destination essaouira = Fixtures.destination(3L);
        when(targetResolver.destination(3L)).thenReturn(essaouira);
        when(itineraryRepository.saveAndFlush(any(Itinerary.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ItineraryResponse response = commands.create(7L,
                plannerRequest(TravelerProfile.FAMILY, 4, Set.of(ActivityCategory.NATURE, ActivityCategory.MUSEUM)));

        assertThat(response.travelerProfile()).isEqualTo(TravelerProfile.FAMILY);
        assertThat(response.travelerCount()).isEqualTo(4);
        assertThat(response.budget()).isEqualByComparingTo("6000");
        assertThat(response.mainDestination().id()).isEqualTo(3L);
        assertThat(response.preferences()).containsExactly(ActivityCategory.MUSEUM, ActivityCategory.NATURE);
        assertThat(response.description()).isEqualTo("Notes");
    }

    @Test
    void create_deducesTravelerCountFromSoloOrCouple_andChecksConsistency() {
        when(targetResolver.destination(3L)).thenReturn(Fixtures.destination(3L));
        when(itineraryRepository.saveAndFlush(any(Itinerary.class))).thenAnswer(invocation -> invocation.getArgument(0));

        assertThat(commands.create(7L, plannerRequest(TravelerProfile.COUPLE, null, null)).travelerCount()).isEqualTo(2);
        assertThat(commands.create(7L, plannerRequest(TravelerProfile.FAMILY, null, null)).travelerCount()).isNull();
        assertThatThrownBy(() -> commands.create(7L, plannerRequest(TravelerProfile.SOLO, 3, null)))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("ne correspond pas au profil");
    }

    @Test
    void create_refusesUnknownMainDestination() {
        when(targetResolver.destination(3L)).thenThrow(new ResourceNotFoundException("Destination", 3L));

        assertThatThrownBy(() -> commands.create(7L, plannerRequest(TravelerProfile.SOLO, 1, null)))
                .isInstanceOf(ResourceNotFoundException.class);
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void update_replacesPreferencesAndClearsAbsentPlannerFields() {
        Itinerary itinerary = itinerary(0);
        itinerary.setTravelerProfile(TravelerProfile.FRIENDS);
        itinerary.setTravelerCount(5);
        itinerary.getPreferences().addAll(Set.of(ActivityCategory.ADVENTURE, ActivityCategory.NATURE));
        owned(itinerary);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);
        when(itemRepository.findByItineraryIdOrderByPositionAscIdAsc(10L)).thenReturn(List.of());
        when(targetResolver.destination(3L)).thenReturn(Fixtures.destination(3L));

        commands.update(7L, 10L, plannerRequest(TravelerProfile.FRIENDS, 6, Set.of(ActivityCategory.NATURE, ActivityCategory.WELLNESS)));
        assertThat(itinerary.getPreferences()).containsExactlyInAnyOrder(ActivityCategory.NATURE, ActivityCategory.WELLNESS);
        assertThat(itinerary.getTravelerCount()).isEqualTo(6);

        commands.update(7L, 10L, request(START, END));
        assertThat(itinerary.getPreferences()).isEmpty();
        assertThat(itinerary.getTravelerProfile()).isNull();
        assertThat(itinerary.getBudget()).isNull();
        assertThat(itinerary.getMainDestination()).isNull();
    }

    @Test
    void addItem_storesStartTimeAndMeal_forARestaurant() {
        Itinerary itinerary = itinerary(0);
        owned(itinerary);
        ItineraryItemRequest request = new ItineraryItemRequest(null, 40L, START, LocalTime.of(12, 30), 90,
                MealType.LUNCH, null);
        when(targetResolver.resolve(request)).thenReturn(new Target(null, Fixtures.restaurant(40L)));
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);
        when(itemRepository.findByItineraryIdOrderByPositionAscIdAsc(10L)).thenReturn(itinerary.getItems());

        ItineraryItemResponse added = service.addItem(7L, 10L, request).items().getFirst();

        assertThat(added.startTime()).isEqualTo(LocalTime.of(12, 30));
        assertThat(added.mealType()).isEqualTo(MealType.LUNCH);
    }

    @Test
    void addItem_refusesAMealOutsideARestaurant() {
        owned(itinerary(0));
        ItineraryItemRequest onActivity = new ItineraryItemRequest(null, 41L, START, null, null, MealType.DINNER, null);
        when(targetResolver.resolve(onActivity)).thenReturn(new Target(null, Fixtures.activity(41L)));
        ItineraryItemRequest onDestination = new ItineraryItemRequest(1L, null, START, null, null, MealType.DINNER, null);
        when(targetResolver.resolve(onDestination)).thenReturn(new Target(Fixtures.destination(1L), null));

        assertThatThrownBy(() -> service.addItem(7L, 10L, onActivity))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("restaurant");
        assertThatThrownBy(() -> service.addItem(7L, 10L, onDestination))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void findMine_givesTheTargetTypePublishedPriceAndCoordinates() {
        Itinerary itinerary = itinerary(0);
        Restaurant restaurant = Fixtures.restaurant(40L);
        restaurant.setAveragePrice(new BigDecimal("150.00"));
        restaurant.setLatitude(31.51);
        restaurant.setLongitude(-9.77);
        Accommodation riad = Fixtures.accommodation(41L);
        riad.setPricePerNight(new BigDecimal("900.00"));
        Activity unpriced = Fixtures.activity(42L);
        Destination destination = Fixtures.destination(1L);
        destination.setLatitude(31.63);
        destination.setLongitude(-8.0);
        List<ItineraryItem> items = List.of(item(itinerary, 0, restaurant, null), item(itinerary, 1, riad, null),
                item(itinerary, 2, unpriced, null), item(itinerary, 3, null, destination));
        owned(itinerary);
        when(itemRepository.findByItineraryIdOrderByPositionAscIdAsc(10L)).thenReturn(items);

        List<TargetSummary> targets = service.findMine(7L, 10L).items().stream().map(ItineraryItemResponse::target).toList();

        assertThat(targets).extracting(TargetSummary::type, TargetSummary::priceUnit, TargetSummary::latitude)
                .containsExactly(
                        tuple(TargetType.RESTAURANT, PriceUnit.PER_PERSON, 31.51),
                        tuple(TargetType.ACCOMMODATION, PriceUnit.PER_NIGHT, null),
                        tuple(TargetType.ACTIVITY, null, null),
                        tuple(TargetType.DESTINATION, null, 31.63));
        assertThat(targets.get(0).price()).isEqualByComparingTo("150");
        assertThat(targets.get(1).price()).isEqualByComparingTo("900");
        assertThat(targets.get(2).price()).isNull();
        assertThat(targets.get(3).price()).isNull();
    }

    private static ItineraryItem item(Itinerary itinerary, int position, Listing listing, Destination destination) {
        ItineraryItem item = new ItineraryItem();
        item.setId(200L + position);
        item.setItinerary(itinerary);
        item.setPosition(position);
        item.setListing(listing);
        item.setDestination(destination);
        return item;
    }

    // ---------- V12 : durée, devise, standing, thème, étapes facultatives ----------

    /** Requête complète V12 ; {@code null} pour un champ Optional = champ absent du JSON. */
    private static ItineraryRequest v12Request(LocalDate start, LocalDate end, Long mainDestinationId,
                                               Optional<CurrencyCode> currency, Optional<Standing> standing,
                                               Optional<TravelTheme> theme, List<Long> stops) {
        return new ItineraryRequest("Séjour", null, start, end, TravelerProfile.COUPLE, 2, new BigDecimal("6000.00"),
                mainDestinationId, Set.of(), currency, standing, theme, stops);
    }

    private void savesAsIs() {
        when(itineraryRepository.saveAndFlush(any(Itinerary.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    private void destinationsExist(long... ids) {
        for (long id : ids) {
            when(targetResolver.destination(id)).thenReturn(Fixtures.destination(id));
        }
    }

    private static void addStops(Itinerary itinerary, long... destinationIds) {
        for (int i = 0; i < destinationIds.length; i++) {
            ItineraryStop stop = new ItineraryStop();
            stop.setId(500L + i);
            stop.setItinerary(itinerary);
            stop.setDestination(Fixtures.destination(destinationIds[i]));
            stop.setPosition(i);
            itinerary.getStops().add(stop);
        }
    }

    @Test
    void create_acceptsOneDayAndFourteenDays() {
        savesAsIs();

        ItineraryResponse oneDay = commands.create(7L, request(START, START));
        ItineraryResponse fourteenDays = commands.create(7L, request(START, START.plusDays(13)));

        assertThat(oneDay.endDate()).isEqualTo(START);
        assertThat(fourteenDays.endDate()).isEqualTo(START.plusDays(13));
    }

    @Test
    void create_refusesFifteenDays() {
        assertThatThrownBy(() -> commands.create(7L, request(START, START.plusDays(14))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("La durée d'un itinéraire ne peut pas dépasser 14 jours");
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void create_withoutDatesOrWithASingleDate_remainsAllowed() {
        savesAsIs();

        assertThat(commands.create(7L, request(null, null)).startDate()).isNull();
        assertThat(commands.create(7L, request(START, null)).startDate()).isEqualTo(START);
    }

    @Test
    void update_refusesNewDatesBeyondFourteenDays() {
        owned(itinerary(0));

        assertThatThrownBy(() -> commands.update(7L, 10L, request(START, START.plusDays(14))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("La durée d'un itinéraire ne peut pas dépasser 14 jours");
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void update_ofALegacyLongItinerary_keepsItEditable_whileItsDatesDoNotChange() {
        Itinerary legacy = itinerary(0);
        legacy.setEndDate(START.plusDays(19)); // 20 jours, créé avant la règle
        owned(legacy);
        when(itineraryRepository.saveAndFlush(legacy)).thenReturn(legacy);

        ItineraryResponse response = commands.update(7L, 10L, new ItineraryRequest("Nouveau titre", null, START,
                START.plusDays(19), null, null, null, null, null, null, null, Optional.of(TravelTheme.SAHARA_DESERT), null));

        assertThat(response.title()).isEqualTo("Nouveau titre");
        assertThat(response.endDate()).isEqualTo(START.plusDays(19));
        assertThat(response.theme()).isEqualTo(TravelTheme.SAHARA_DESERT);
        // Changer ses dates impose la limite, même pour raccourcir à 16 jours.
        assertThatThrownBy(() -> commands.update(7L, 10L, request(START, START.plusDays(15))))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void findMine_stopPositionsWithGaps_areReturnedAsTheirRank_withoutChangingTheEntities() {
        Itinerary trip = itinerary(0);
        addStops(trip, 5L, 4L, 6L);
        // Positions stockées 5, 0, 2 (trous laissés par des suppressions en cascade), dans un autre ordre que la liste.
        trip.getStops().get(0).setPosition(5);
        trip.getStops().get(1).setPosition(0);
        trip.getStops().get(2).setPosition(2);
        owned(trip);

        ItineraryResponse response = service.findMine(7L, 10L);

        assertThat(response.stops()).extracting(s -> s.position(), s -> s.destination().id())
                .containsExactly(tuple(0, 4L), tuple(1, 6L), tuple(2, 5L));
        // Lecture seule : ni position ni ordre de la collection modifiés, rien d'enregistré.
        assertThat(trip.getStops()).extracting(ItineraryStop::getPosition).containsExactly(5, 0, 2);
        assertThat(trip.getStops()).extracting(stop -> stop.getDestination().getId()).containsExactly(5L, 4L, 6L);
        verify(itineraryRepository, never()).save(any());
        verify(itineraryRepository, never()).flush();
    }

    @Test
    void findMine_ofALegacyItinerary_givesNullV12FieldsAndNoStop() {
        Itinerary legacy = itinerary(0);
        owned(legacy);

        ItineraryResponse response = service.findMine(7L, 10L);

        assertThat(response.currency()).isNull();
        assertThat(response.standing()).isNull();
        assertThat(response.theme()).isNull();
        assertThat(response.exchangeRate()).isNull();
        assertThat(response.exchangeRateDate()).isNull();
        assertThat(response.exchangeRateSource()).isNull();
        assertThat(response.stops()).isEmpty();
    }

    @Test
    void create_storesCurrencyStandingTheme_andTheStopsInTheGivenOrder() {
        destinationsExist(3L, 5L, 4L, 6L);
        savesAsIs();
        rateOf(CurrencyCode.EUR, "0.090582");

        ItineraryResponse response = commands.create(7L, v12Request(START, END, 3L, Optional.of(CurrencyCode.EUR),
                Optional.of(Standing.LUXURY_RIAD), Optional.of(TravelTheme.CULINARY_SAFARI), List.of(5L, 4L, 6L)));

        assertThat(response.currency()).isEqualTo(CurrencyCode.EUR);
        assertThat(response.standing()).isEqualTo(Standing.LUXURY_RIAD);
        assertThat(response.theme()).isEqualTo(TravelTheme.CULINARY_SAFARI);
        // Budget saisi en euros (devise de la requête), stocké en MAD : 6 000 ÷ 0,090582 = 66 238,33.
        assertThat(response.budget()).isEqualByComparingTo("66238.33");
        assertThat(response.budgetAmount()).isEqualTo(new BigDecimal("6000.00"));
        assertThat(response.budgetCurrency()).isEqualTo(CurrencyCode.EUR);
        assertThat(response.exchangeRate()).isEqualTo(new BigDecimal("0.090582"));
        assertThat(response.exchangeRateDate()).isEqualTo(RATE_DATE);
        assertThat(response.exchangeRateSource()).isEqualTo(ExchangeRateService.SOURCE);
        assertThat(response.stops()).extracting(s -> s.position(), s -> s.destination().id())
                .containsExactly(tuple(0, 5L), tuple(1, 4L), tuple(2, 6L));
    }

    @Test
    void create_withAbsentOrNullV12Fields_storesNothing() {
        savesAsIs();

        ItineraryResponse absent = commands.create(7L, v12Request(START, END, null, null, null, null, null));
        ItineraryResponse explicitNull = commands.create(7L, v12Request(START, END, null, Optional.empty(),
                Optional.empty(), Optional.empty(), List.of()));

        for (ItineraryResponse response : List.of(absent, explicitNull)) {
            assertThat(response.currency()).isNull();
            assertThat(response.standing()).isNull();
            assertThat(response.theme()).isNull();
            assertThat(response.stops()).isEmpty();
            assertThat(response.budget()).isEqualByComparingTo("6000.00");
            assertThat(response.budgetCurrency()).isEqualTo(CurrencyCode.MAD);
            assertThat(response.exchangeRate()).isNull();
        }
        verifyNoInteractions(exchangeRateService);
    }

    @Test
    void update_absentField_keepsTheValue_explicitNull_clearsIt_value_replacesIt() {
        Itinerary itinerary = itinerary(0);
        itinerary.setCurrency(CurrencyCode.GBP);
        itinerary.setStanding(Standing.STANDARD);
        itinerary.setTheme(TravelTheme.NATURE_HIKING);
        owned(itinerary);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);
        // Devise GBP enregistrée en phase 1 sans taux : il est figé au prochain enregistrement.
        rateOf(CurrencyCode.GBP, "0.07577");

        ItineraryResponse response = commands.update(7L, 10L, v12Request(START, END, null,
                null, Optional.empty(), Optional.of(TravelTheme.LUXURY_SPA), null));

        assertThat(response.currency()).isEqualTo(CurrencyCode.GBP);
        assertThat(response.exchangeRate()).isEqualTo(new BigDecimal("0.07577"));
        // Devise absente de la requête : budget en MAD (comportement des clients existants).
        assertThat(response.budget()).isEqualByComparingTo("6000.00");
        assertThat(response.standing()).isNull();
        assertThat(response.theme()).isEqualTo(TravelTheme.LUXURY_SPA);
    }

    @Test
    void update_absentStops_keepsThem_withoutRewriting() {
        Itinerary itinerary = itinerary(0);
        addStops(itinerary, 5L, 4L);
        owned(itinerary);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);

        ItineraryResponse response = commands.update(7L, 10L, v12Request(START, END, null, null, null, null, null));

        assertThat(response.stops()).extracting(s -> s.destination().id()).containsExactly(5L, 4L);
        verify(itineraryRepository, never()).flush();
    }

    @Test
    void update_emptyStops_removesThemAll() {
        Itinerary itinerary = itinerary(0);
        addStops(itinerary, 5L, 4L);
        owned(itinerary);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);

        ItineraryResponse response = commands.update(7L, 10L, v12Request(START, END, null, null, null, null, List.of()));

        assertThat(response.stops()).isEmpty();
        assertThat(itinerary.getStops()).isEmpty();
        verify(itineraryRepository).flush();
    }

    @Test
    void update_newStops_deleteTheOldRowsBeforeInsertingTheNewOrder() {
        Itinerary itinerary = itinerary(0);
        addStops(itinerary, 5L, 4L);
        owned(itinerary);
        destinationsExist(4L, 6L, 5L);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);

        ItineraryResponse response = commands.update(7L, 10L, v12Request(START, END, null, null, null, null,
                List.of(4L, 6L, 5L)));

        assertThat(response.stops()).extracting(s -> s.position(), s -> s.destination().id())
                .containsExactly(tuple(0, 4L), tuple(1, 6L), tuple(2, 5L));
        assertThat(itinerary.getStops()).allSatisfy(stop -> assertThat(stop.getId()).isNull()); // nouvelles lignes
        InOrder order = inOrder(itineraryRepository);
        order.verify(itineraryRepository).flush();
        order.verify(itineraryRepository).saveAndFlush(itinerary);
    }

    @Test
    void update_sameStopsInTheSameOrder_rewritesNothing() {
        Itinerary itinerary = itinerary(0);
        addStops(itinerary, 5L, 4L);
        owned(itinerary);
        destinationsExist(5L, 4L);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);

        commands.update(7L, 10L, v12Request(START, END, null, null, null, null, List.of(5L, 4L)));

        assertThat(itinerary.getStops()).extracting(ItineraryStop::getId).containsExactly(500L, 501L);
        verify(itineraryRepository, never()).flush();
    }

    @Test
    void stops_refuseMoreThanTenDuplicatesTheMainDestinationOrAMissingId() {
        destinationsExist(3L);
        List<Long> eleven = List.of(11L, 12L, 13L, 14L, 15L, 16L, 17L, 18L, 19L, 20L, 21L);

        assertThatThrownBy(() -> commands.create(7L, v12Request(START, END, null, null, null, null, eleven)))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Un itinéraire compte au plus 10 étapes facultatives");
        assertThatThrownBy(() -> commands.create(7L, v12Request(START, END, null, null, null, null, List.of(4L, 4L))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Une destination ne peut figurer qu'une fois parmi les étapes facultatives");
        assertThatThrownBy(() -> commands.create(7L, v12Request(START, END, 3L, null, null, null, List.of(3L))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("La destination principale ne peut pas être aussi une étape facultative");
        assertThatThrownBy(() -> commands.create(7L, v12Request(START, END, null, null, null, null,
                java.util.Arrays.asList(4L, null))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Une étape facultative doit indiquer une destination");
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void stops_unknownDestination_isNotFound() {
        when(targetResolver.destination(404L)).thenThrow(new ResourceNotFoundException("Destination", 404L));

        assertThatThrownBy(() -> commands.create(7L, v12Request(START, END, null, null, null, null, List.of(404L))))
                .isInstanceOf(ResourceNotFoundException.class);
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void update_keptStops_mustNotContainTheNewMainDestination() {
        Itinerary itinerary = itinerary(0);
        addStops(itinerary, 5L, 4L);
        owned(itinerary);
        destinationsExist(4L);

        assertThatThrownBy(() -> commands.update(7L, 10L, v12Request(START, END, 4L, null, null, null, null)))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("La destination principale ne peut pas être aussi une étape facultative");
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    // ---------- Devises : budget saisi dans la devise, stocké en MAD, taux figé ----------

    private static final LocalDate RATE_DATE = LocalDate.of(2026, 12, 20);

    private void rateOf(CurrencyCode currency, String rate) {
        when(exchangeRateService.currentRate(currency)).thenReturn(new ExchangeRateService.Snapshot(currency,
                new BigDecimal(rate), RATE_DATE, ExchangeRateService.SOURCE));
    }

    private static Itinerary inEuros(String rate) {
        Itinerary itinerary = itinerary(0);
        itinerary.setCurrency(CurrencyCode.EUR);
        itinerary.setExchangeRate(new BigDecimal(rate));
        itinerary.setExchangeRateDate(LocalDate.of(2026, 12, 1));
        itinerary.setExchangeRateSource(ExchangeRateService.SOURCE);
        return itinerary;
    }

    private static ItineraryRequest budgetRequest(String budget, Optional<CurrencyCode> currency) {
        return new ItineraryRequest("Séjour", null, START, END, TravelerProfile.COUPLE, 2, new BigDecimal(budget),
                null, Set.of(), currency, null, null, null);
    }

    @Test
    void update_budgetOnly_keepsTheFrozenRate_withoutCallingTheProvider() {
        Itinerary itinerary = inEuros("0.09");
        owned(itinerary);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);

        ItineraryResponse response = commands.update(7L, 10L, budgetRequest("900", Optional.of(CurrencyCode.EUR)));

        assertThat(itinerary.getBudget()).isEqualByComparingTo("10000.00"); // 900 ÷ 0,09
        assertThat(response.budgetAmount()).isEqualTo(new BigDecimal("900.00"));
        assertThat(itinerary.getExchangeRate()).isEqualTo(new BigDecimal("0.09"));
        assertThat(itinerary.getExchangeRateDate()).isEqualTo(LocalDate.of(2026, 12, 1));
        verifyNoInteractions(exchangeRateService);
    }

    @Test
    void update_changingTheCurrency_freezesTheNewRate() {
        Itinerary itinerary = inEuros("0.09");
        owned(itinerary);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);
        rateOf(CurrencyCode.USD, "0.096788");

        ItineraryResponse response = commands.update(7L, 10L, budgetRequest("6000", Optional.of(CurrencyCode.USD)));

        assertThat(response.currency()).isEqualTo(CurrencyCode.USD);
        assertThat(response.exchangeRate()).isEqualTo(new BigDecimal("0.096788"));
        assertThat(response.exchangeRateDate()).isEqualTo(RATE_DATE);
        assertThat(response.budget()).isEqualByComparingTo("61991.16"); // 6 000 ÷ 0,096788
        assertThat(response.budgetAmount()).isEqualTo(new BigDecimal("6000.00"));
    }

    @Test
    void update_backToMad_clearsTheRate() {
        Itinerary itinerary = inEuros("0.09");
        owned(itinerary);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);

        ItineraryResponse response = commands.update(7L, 10L, budgetRequest("5000", Optional.of(CurrencyCode.MAD)));

        assertThat(response.currency()).isEqualTo(CurrencyCode.MAD);
        assertThat(response.budget()).isEqualByComparingTo("5000");
        assertThat(response.exchangeRate()).isNull();
        assertThat(response.exchangeRateDate()).isNull();
        assertThat(response.exchangeRateSource()).isNull();
        verifyNoInteractions(exchangeRateService);
    }

    @Test
    void create_whenNoRateIsAvailable_isA503_andSavesNothing() {
        when(exchangeRateService.currentRate(CurrencyCode.EUR)).thenThrow(new ExternalServiceException(
                "Taux de change indisponible pour le moment : réessayez plus tard ou choisissez le dirham (MAD)"));

        assertThatThrownBy(() -> commands.create(7L, budgetRequest("1000", Optional.of(CurrencyCode.EUR))))
                .isInstanceOf(ExternalServiceException.class);
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    // ---------- E-3 : taux reçu par l'écriture, jamais demandé au fournisseur dans la transaction ----------

    private static ExchangeRateService.Snapshot snapshot(CurrencyCode currency, String rate) {
        return new ExchangeRateService.Snapshot(currency, new BigDecimal(rate), RATE_DATE, ExchangeRateService.SOURCE);
    }

    @Test
    void create_inAForeignCurrency_withoutRate_asksForItBeforeAnyWrite() {
        assertThatThrownBy(() -> service.create(7L, budgetRequest("1000", Optional.of(CurrencyCode.EUR)), null))
                .isInstanceOfSatisfying(RateRequiredException.class,
                        e -> assertThat(e.currency()).isEqualTo(CurrencyCode.EUR));
        verify(itineraryRepository, never()).saveAndFlush(any());
        verifyNoInteractions(exchangeRateService);
    }

    @Test
    void create_withTheRateOfAnotherCurrency_asksForTheRightOne() {
        assertThatThrownBy(() -> service.create(7L, budgetRequest("1000", Optional.of(CurrencyCode.EUR)),
                snapshot(CurrencyCode.USD, "0.096788")))
                .isInstanceOfSatisfying(RateRequiredException.class,
                        e -> assertThat(e.currency()).isEqualTo(CurrencyCode.EUR));
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void create_withTheRateReceived_freezesIt_andConvertsTheBudgetExactlyAsBefore() {
        savesAsIs();

        ItineraryResponse response = service.create(7L, budgetRequest("6000", Optional.of(CurrencyCode.USD)),
                snapshot(CurrencyCode.USD, "0.096788"));

        assertThat(response.exchangeRate()).isEqualTo(new BigDecimal("0.096788"));
        assertThat(response.exchangeRateDate()).isEqualTo(RATE_DATE);
        assertThat(response.exchangeRateSource()).isEqualTo(ExchangeRateService.SOURCE);
        assertThat(response.budget()).isEqualByComparingTo("61991.16"); // 6 000 ÷ 0,096788
        verifyNoInteractions(exchangeRateService);
    }

    @Test
    void update_whenARateIsNeededButMissing_leavesTheItineraryUntouched() {
        Itinerary itinerary = inEuros("0.09");
        itinerary.setTitle("Titre d'origine");
        owned(itinerary);

        assertThatThrownBy(() -> service.update(7L, 10L, budgetRequest("6000", Optional.of(CurrencyCode.USD)), null))
                .isInstanceOf(RateRequiredException.class);

        assertThat(itinerary.getTitle()).isEqualTo("Titre d'origine");
        assertThat(itinerary.getCurrency()).isEqualTo(CurrencyCode.EUR);
        assertThat(itinerary.getExchangeRate()).isEqualTo(new BigDecimal("0.09"));
        assertThat(itinerary.getBudget()).isNull();
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void update_budgetOnly_withAFrozenRate_needsNoRate_andIgnoresAnUnneededOne() {
        Itinerary itinerary = inEuros("0.09");
        owned(itinerary);
        when(itineraryRepository.saveAndFlush(itinerary)).thenReturn(itinerary);

        service.update(7L, 10L, budgetRequest("900", Optional.of(CurrencyCode.EUR)), snapshot(CurrencyCode.EUR, "0.5"));

        assertThat(itinerary.getExchangeRate()).isEqualTo(new BigDecimal("0.09"));
        assertThat(itinerary.getBudget()).isEqualByComparingTo("10000.00");
    }

    @Test
    void create_refusesABudgetTooHighOnceConvertedToDirhams() {
        rateOf(CurrencyCode.GBP, "0.07577");

        assertThatThrownBy(() -> commands.create(7L, budgetRequest("9999999999.99", Optional.of(CurrencyCode.GBP))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Le budget est trop élevé une fois converti en dirhams");
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void findMine_ofAnItineraryInEuros_givesEveryAmountInEuros_withExactSums() {
        Itinerary itinerary = inEuros("0.090582"); // 1er au 5 mars : 5 jours, 4 nuits
        itinerary.setTravelerCount(2);
        itinerary.setBudget(new BigDecimal("11039.72")); // 1 000 EUR saisis
        Accommodation riad = Fixtures.accommodation(40L);
        riad.setPricePerNight(new BigDecimal("900.00"));
        Restaurant restaurant = Fixtures.restaurant(41L);
        restaurant.setAveragePrice(new BigDecimal("150.00"));
        ItineraryItem stay = pricedStep(itinerary, 100L, 0, riad, START);
        ItineraryItem lunch = pricedStep(itinerary, 101L, 1, restaurant, START.plusDays(1));
        owned(itinerary);
        when(itemRepository.findByItineraryIdOrderByPositionAscIdAsc(10L)).thenReturn(List.of(stay, lunch));

        ItineraryResponse response = service.findMine(7L, 10L);

        assertThat(response.budget()).isEqualByComparingTo("11039.72"); // stocké, en MAD
        assertThat(response.budgetAmount()).isEqualTo(new BigDecimal("1000.00"));
        assertThat(response.budgetCurrency()).isEqualTo(CurrencyCode.EUR);
        // 900 MAD → 81,52 EUR la nuit × 4 ; 150 MAD → 13,59 EUR par personne × 2.
        assertThat(response.items()).extracting(ItineraryItemResponse::unitPrice, ItineraryItemResponse::estimatedCost)
                .containsExactly(tuple(new BigDecimal("81.52"), new BigDecimal("326.08")),
                        tuple(new BigDecimal("13.59"), new BigDecimal("27.18")));
        var breakdown = response.budgetBreakdown();
        assertThat(breakdown.currency()).isEqualTo("EUR");
        assertThat(breakdown.budget()).isEqualTo(new BigDecimal("1000.00"));
        assertThat(breakdown.estimatedSpent()).isEqualTo(new BigDecimal("353.26"));
        assertThat(breakdown.remaining()).isEqualTo(new BigDecimal("646.74"));
        assertThat(breakdown.envelopes()).extracting(e -> e.planned())
                .containsExactly(new BigDecimal("400.00"), new BigDecimal("300.00"), new BigDecimal("300.00"));
        assertThat(breakdown.daily().stream().map(d -> d.estimated().total()).reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo("353.26");
        assertThat(breakdown.daily().stream().map(d -> d.planned().total()).reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo("1000.00");
        verifyNoInteractions(exchangeRateService);
    }

    @Test
    void findMine_ofACurrencyWithoutFrozenRate_showsDirhams_withAWarning() {
        Itinerary itinerary = itinerary(0);
        itinerary.setCurrency(CurrencyCode.EUR); // enregistré en phase 1, avant la conversion
        itinerary.setBudget(new BigDecimal("6000.00"));
        owned(itinerary);

        ItineraryResponse response = service.findMine(7L, 10L);

        assertThat(response.budgetCurrency()).isEqualTo(CurrencyCode.MAD);
        assertThat(response.budgetAmount()).isEqualTo(new BigDecimal("6000.00"));
        assertThat(response.budgetBreakdown().currency()).isEqualTo("MAD");
        assertThat(response.budgetBreakdown().warnings().getFirst()).isEqualTo(
                "Taux de change EUR non fixé : montants affichés en MAD. "
                        + "Enregistrez de nouveau l'itinéraire en EUR pour fixer le taux.");
        verifyNoInteractions(exchangeRateService);
    }

    // ---------- Budget calculé par le serveur ----------

    private ItineraryItem pricedStep(Itinerary itinerary, long id, int position, Listing listing, LocalDate date) {
        ItineraryItem item = new ItineraryItem();
        item.setId(id);
        item.setItinerary(itinerary);
        item.setPosition(position);
        item.setListing(listing);
        item.setVisitDate(date);
        itinerary.getItems().add(item);
        return item;
    }

    @Test
    void responses_carryTheServerBudget_andTheCostOfEachStep() {
        Itinerary itinerary = itinerary(0); // 1er au 5 mars : 5 jours, 4 nuits
        itinerary.setTravelerProfile(TravelerProfile.COUPLE);
        itinerary.setTravelerCount(2);
        itinerary.setBudget(new BigDecimal("10000.00"));
        Accommodation riad = Fixtures.accommodation(40L);
        riad.setPricePerNight(new BigDecimal("900.00"));
        Restaurant restaurant = Fixtures.restaurant(41L);
        restaurant.setAveragePrice(new BigDecimal("150.00"));
        ItineraryItem stay = pricedStep(itinerary, 100L, 0, riad, START);
        ItineraryItem lunch = pricedStep(itinerary, 101L, 1, restaurant, START.plusDays(1));
        owned(itinerary);
        when(itemRepository.findByItineraryIdOrderByPositionAscIdAsc(10L)).thenReturn(List.of(stay, lunch));

        ItineraryResponse response = service.findMine(7L, 10L);

        assertThat(response.items()).extracting(ItineraryItemResponse::estimatedCost, ItineraryItemResponse::nightsCounted)
                .containsExactly(tuple(new BigDecimal("3600.00"), 4), tuple(new BigDecimal("300.00"), null));
        assertThat(response.budgetBreakdown().budget()).isEqualByComparingTo("10000.00");
        assertThat(response.budgetBreakdown().estimatedSpent()).isEqualByComparingTo("3900.00");
        assertThat(response.budgetBreakdown().remaining()).isEqualByComparingTo("6100.00");
        assertThat(response.budgetBreakdown().daily()).hasSize(5);
        assertThat(response.budgetBreakdown().currency()).isEqualTo("MAD");
    }

    @Test
    void responses_ofALegacyItinerary_giveSpendingOnly_forOneTraveller() {
        Itinerary legacy = itinerary(0);
        Restaurant restaurant = Fixtures.restaurant(41L);
        restaurant.setAveragePrice(new BigDecimal("150.00"));
        ItineraryItem lunch = pricedStep(legacy, 101L, 0, restaurant, START);
        owned(legacy);
        when(itemRepository.findByItineraryIdOrderByPositionAscIdAsc(10L)).thenReturn(List.of(lunch));

        ItineraryResponse response = service.findMine(7L, 10L);

        assertThat(response.budgetBreakdown().budget()).isNull();
        assertThat(response.budgetBreakdown().travelers()).isEqualTo(1);
        assertThat(response.budgetBreakdown().estimatedSpent()).isEqualByComparingTo("150.00");
        assertThat(response.items().getFirst().estimatedCost()).isEqualByComparingTo("150.00");
    }

    // --- P1.b : règle commune budget → MAD (itinéraires et assistant IA) ----------------------------------

    @Test
    void budgetToMad_inDirhams_keepsTheAmountAsTyped_upToTheCap() {
        assertThat(ItineraryService.budgetToMad(new BigDecimal("3000"), MoneyConverter.MAD)).isEqualTo(new BigDecimal("3000"));
        assertThat(ItineraryService.budgetToMad(ItineraryService.MAX_BUDGET_MAD, MoneyConverter.MAD))
                .isEqualTo(ItineraryService.MAX_BUDGET_MAD);
    }

    @Test
    void budgetToMad_inForeignCurrency_roundsHalfUpToTheCent_andRefusesAboveTheCapOnceConverted() {
        MoneyConverter euros = new MoneyConverter(CurrencyCode.EUR, new BigDecimal("0.090582"));

        // 1 000 ÷ 0,090582 = 11 039,7209… → 11 039,72 ; 0,05 ÷ 0,090582 = 0,55198… → 0,55.
        assertThat(ItineraryService.budgetToMad(new BigDecimal("1000"), euros)).isEqualTo(new BigDecimal("11039.72"));
        assertThat(ItineraryService.budgetToMad(new BigDecimal("0.05"), euros)).isEqualTo(new BigDecimal("0.55"));
        assertThatThrownBy(() -> ItineraryService.budgetToMad(new BigDecimal("1000000000"), euros))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Le budget est trop élevé une fois converti en dirhams");
    }
}
