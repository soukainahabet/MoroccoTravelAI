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
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Itinerary;
import ma.moroccotravel.api.entity.ItineraryItem;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.MealType;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.entity.TravelerProfile;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.ItineraryItemRepository;
import ma.moroccotravel.api.repository.ItineraryRepository;
import ma.moroccotravel.api.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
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
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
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

    private ItineraryService service;

    @BeforeEach
    void setUp() {
        service = new ItineraryService(itineraryRepository, itemRepository, userRepository, targetResolver,
                new TargetMapper());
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
        return new ItineraryRequest("Circuit", null, start, end, null, null, null, null, null);
    }

    private static ItineraryRequest plannerRequest(TravelerProfile profile, Integer count, Set<ActivityCategory> preferences) {
        return new ItineraryRequest("Séjour", "Notes", START, END, profile, count, new BigDecimal("6000.00"), 3L,
                preferences);
    }

    private void owned(Itinerary itinerary) {
        when(itineraryRepository.findByIdAndUserId(10L, 7L)).thenReturn(Optional.of(itinerary));
    }

    @Test
    void create_refusesEndBeforeStart() {
        assertThatThrownBy(() -> service.create(7L, request(END, START)))
                .isInstanceOf(InvalidRequestException.class);
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void create_refusesBeyondMaximumPerUser() {
        when(itineraryRepository.countByUserId(7L)).thenReturn((long) ItineraryService.MAX_ITINERARIES_PER_USER);

        assertThatThrownBy(() -> service.create(7L, request(null, null)))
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

        assertThatThrownBy(() -> service.update(7L, 10L,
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

        ItineraryResponse response = service.create(7L,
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

        assertThat(service.create(7L, plannerRequest(TravelerProfile.COUPLE, null, null)).travelerCount()).isEqualTo(2);
        assertThat(service.create(7L, plannerRequest(TravelerProfile.FAMILY, null, null)).travelerCount()).isNull();
        assertThatThrownBy(() -> service.create(7L, plannerRequest(TravelerProfile.SOLO, 3, null)))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("ne correspond pas au profil");
    }

    @Test
    void create_refusesUnknownMainDestination() {
        when(targetResolver.destination(3L)).thenThrow(new ResourceNotFoundException("Destination", 3L));

        assertThatThrownBy(() -> service.create(7L, plannerRequest(TravelerProfile.SOLO, 1, null)))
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

        service.update(7L, 10L, plannerRequest(TravelerProfile.FRIENDS, 6, Set.of(ActivityCategory.NATURE, ActivityCategory.WELLNESS)));
        assertThat(itinerary.getPreferences()).containsExactlyInAnyOrder(ActivityCategory.NATURE, ActivityCategory.WELLNESS);
        assertThat(itinerary.getTravelerCount()).isEqualTo(6);

        service.update(7L, 10L, request(START, END));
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
}
