package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.NearbyPlaceResponse;
import ma.moroccotravel.api.dto.NearbyPlaceType;
import ma.moroccotravel.api.dto.NearbyResponse;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.geo.GeoPoint;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.repository.EventRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;

import java.time.Clock;
import java.time.Instant;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Lieux à proximité : validation, rectangle, distance exacte, filtres, tri, limite. */
@ExtendWith(MockitoExtension.class)
class NearbyServiceTest {

    /** 2026-12-20 23:30 UTC = 2026-12-21 00:30 au Maroc (UTC+1) : « aujourd'hui » vaut le 21. */
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-20T23:30:00Z"), ZoneOffset.UTC);
    /** Place Jemaa el-Fna, Marrakech. */
    private static final double LAT = 31.6258;
    private static final double LON = -7.9891;

    @Mock
    private DestinationRepository destinationRepository;
    @Mock
    private ListingRepository listingRepository;
    @Mock
    private EventRepository eventRepository;

    private NearbyService service;

    @BeforeEach
    void setUp() {
        service = new NearbyService(destinationRepository, listingRepository, eventRepository, CLOCK);
    }

    private static Destination destination(long id, String name, double latitude, double longitude) {
        Destination destination = Fixtures.destination(id);
        destination.setName(name);
        destination.setLatitude(latitude);
        destination.setLongitude(longitude);
        return destination;
    }

    private static <L extends Listing> L located(L listing, String name, double latitude, double longitude) {
        listing.setName(name);
        listing.setLatitude(latitude);
        listing.setLongitude(longitude);
        return listing;
    }

    private static Event event(long id, String name, double latitude, double longitude) {
        Event event = new Event();
        event.setId(id);
        event.setDestination(Fixtures.destination(1L));
        event.setStatus(ListingStatus.ACTIVE);
        event.setEventCategory(EventCategory.FESTIVAL);
        event.setStartDate(LocalDate.of(2026, 12, 20));
        event.setEndDate(LocalDate.of(2026, 12, 24));
        return located(event, name, latitude, longitude);
    }

    private void stubEmpty() {
        when(destinationRepository.findInBox(anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(List.of());
        when(listingRepository.findInBox(any(), any(), anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(List.of());
        when(eventRepository.findUpcomingInBox(any(), any(), anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(List.of());
    }

    // ---------- Distance ----------

    @Test
    void haversine_matchesReferenceDistances() {
        assertThat(NearbyService.distanceMeters(33.5731, -7.5898, 34.0209, -6.8416)).isCloseTo(85_201, within(1.0));
        assertThat(NearbyService.distanceMeters(31.6295, -7.9811, 33.5731, -7.5898)).isCloseTo(219_205, within(1.0));
        assertThat(NearbyService.distanceMeters(31.626, -7.989, 31.636, -7.989)).isCloseTo(1_112, within(1.0));
        assertThat(NearbyService.distanceMeters(LAT, LON, LAT, LON)).isZero();
    }

    @Test
    void box_containsTheWholeCircle() {
        NearbyService.Box box = NearbyService.Box.around(new GeoPoint(31.626, -7.989), 10);
        // Points à exactement 10 km au nord et à l'est sont dans le rectangle.
        double north = box.maxLatitude();
        double east = box.maxLongitude();
        assertThat(NearbyService.distanceMeters(31.626, -7.989, north, -7.989)).isCloseTo(10_000, within(1.0));
        assertThat(NearbyService.distanceMeters(31.626, -7.989, 31.626, east)).isGreaterThanOrEqualTo(9_999);
        assertThat(box.minLatitude()).isLessThan(31.626 - 0.08);
    }

    // ---------- Recherche ----------

    @Test
    void search_returnsRealPlacesSortedByExactDistance_withRoundedOrigin() {
        Destination medina = destination(1, "Médina", 31.6310, -7.9890);           // ~580 m
        Restaurant cafe = located(Fixtures.restaurant(10L), "Café", 31.6259, -7.9892); // ~10 m
        cafe.setCuisine("Marocaine");
        Accommodation riad = located(Fixtures.accommodation(11L), "Riad", 31.6400, -7.9900); // ~1,6 km
        Activity hammam = located(Fixtures.activity(12L), "Hammam", 31.6800, -7.9900);       // ~6 km
        Event festival = event(13L, "Festival", 31.6262, -7.9895);                          // ~60 m
        when(destinationRepository.findInBox(anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(List.of(medina));
        when(listingRepository.findInBox(eq(ListingStatus.ACTIVE), any(), anyDouble(), anyDouble(), anyDouble(),
                anyDouble(), any())).thenReturn(List.<Listing>of(cafe, riad, hammam));
        when(eventRepository.findUpcomingInBox(eq(ListingStatus.ACTIVE), eq(LocalDate.of(2026, 12, 21)), anyDouble(),
                anyDouble(), anyDouble(), anyDouble(), any())).thenReturn(List.of(festival));

        NearbyResponse response = service.search(31.625849, -7.989137, null, null, null);

        assertThat(response.latitude()).isEqualTo(31.626);
        assertThat(response.longitude()).isEqualTo(-7.989);
        assertThat(response.radiusKm()).isEqualTo(10);
        assertThat(response.limit()).isEqualTo(20);
        assertThat(response.truncated()).isFalse();
        assertThat(response.places()).extracting(NearbyPlaceResponse::name)
                .containsExactly("Café", "Festival", "Médina", "Riad", "Hammam");
        assertThat(response.places()).isSortedAccordingTo(
                java.util.Comparator.comparingLong(NearbyPlaceResponse::distanceMeters));
        NearbyPlaceResponse first = response.places().getFirst();
        assertThat(first.type()).isEqualTo(NearbyPlaceType.RESTAURANT);
        assertThat(first.cuisine()).isEqualTo("Marocaine");
        assertThat(first.category()).isNull();
        assertThat(first.distanceMeters()).isEqualTo(
                Math.round(NearbyService.distanceMeters(31.626, -7.989, 31.6259, -7.9892)));
        NearbyPlaceResponse event = response.places().get(1);
        assertThat(event.type()).isEqualTo(NearbyPlaceType.EVENT);
        assertThat(event.category()).isEqualTo("FESTIVAL");
        assertThat(event.startDate()).isEqualTo(LocalDate.of(2026, 12, 20));
        assertThat(event.endDate()).isEqualTo(LocalDate.of(2026, 12, 24));
        assertThat(response.places().get(2).category()).isEqualTo("MEDINA");
        assertThat(response.places().get(2).city()).isEqualTo("Marrakech");
        assertThat(response.places().get(3).category()).isEqualTo("RIAD");
        assertThat(response.places().get(4).category()).isEqualTo("EXCURSION");
    }

    @Test
    void search_exposesTheStoredPriceOfEachService_andNoneForDestinations() {
        Destination medina = destination(1, "Médina", 31.6310, -7.9890);
        Restaurant cafe = located(Fixtures.restaurant(10L), "Café", 31.6259, -7.9892);
        cafe.setAveragePrice(new BigDecimal("90.00"));
        Accommodation riad = located(Fixtures.accommodation(11L), "Riad", 31.6400, -7.9900);
        riad.setPricePerNight(new BigDecimal("850.00"));
        Activity hammam = located(Fixtures.activity(12L), "Hammam", 31.6800, -7.9900);
        hammam.setPrice(null);
        Event festival = event(13L, "Festival", 31.6262, -7.9895);
        festival.setPrice(new BigDecimal("50.00"));
        when(destinationRepository.findInBox(anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(List.of(medina));
        when(listingRepository.findInBox(any(), any(), anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(List.<Listing>of(cafe, riad, hammam));
        when(eventRepository.findUpcomingInBox(any(), any(), anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(List.of(festival));

        NearbyResponse response = service.search(31.626, -7.989, null, null, null);

        assertThat(response.places()).extracting(NearbyPlaceResponse::name, NearbyPlaceResponse::price)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple("Café", new BigDecimal("90.00")),
                        org.assertj.core.groups.Tuple.tuple("Festival", new BigDecimal("50.00")),
                        org.assertj.core.groups.Tuple.tuple("Médina", null),
                        org.assertj.core.groups.Tuple.tuple("Riad", new BigDecimal("850.00")),
                        org.assertj.core.groups.Tuple.tuple("Hammam", null));
    }

    @Test
    void search_excludesCandidatesOfTheBoxCornersBeyondTheRadius() {
        // Coin du rectangle de 1 km : ~0,9 km en latitude et en longitude, donc ~1,3 km en diagonale.
        Destination corner = destination(2, "Coin", 31.626 + 0.0085, -7.989 + 0.0100);
        Destination inside = destination(3, "Dedans", 31.626 + 0.0050, -7.989);
        when(destinationRepository.findInBox(anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(List.of(corner, inside));

        NearbyResponse response = service.search(LAT, LON, 1, null, Set.of(NearbyPlaceType.DESTINATION));

        assertThat(response.places()).extracting(NearbyPlaceResponse::name).containsExactly("Dedans");
        assertThat(response.places().getFirst().distanceMeters()).isLessThanOrEqualTo(1000);
    }

    @Test
    void search_usesTheBoxAroundTheRoundedOrigin_andCapsCandidates() {
        stubEmpty();
        service.search(LAT, LON, 10, null, null);

        ArgumentCaptor<Double> minLat = ArgumentCaptor.forClass(Double.class);
        ArgumentCaptor<Double> maxLat = ArgumentCaptor.forClass(Double.class);
        ArgumentCaptor<Pageable> page = ArgumentCaptor.forClass(Pageable.class);
        verify(destinationRepository).findInBox(minLat.capture(), maxLat.capture(), anyDouble(), anyDouble(),
                page.capture());
        NearbyService.Box expected = NearbyService.Box.around(new GeoPoint(31.626, -7.989), 10);
        assertThat(minLat.getValue()).isEqualTo(expected.minLatitude());
        assertThat(maxLat.getValue()).isEqualTo(expected.maxLatitude());
        assertThat(page.getValue().getPageSize()).isEqualTo(NearbyService.MAX_CANDIDATES);
        assertThat(page.getValue().getPageNumber()).isZero();
    }

    @Test
    void search_appliesTheLimit_andFlagsTruncation() {
        List<Destination> many = IntStream.rangeClosed(1, 30)
                .mapToObj(i -> destination(i, "D" + i, 31.626 + i * 0.0001, -7.989)).toList();
        when(destinationRepository.findInBox(anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(many);

        NearbyResponse response = service.search(LAT, LON, null, 5, Set.of(NearbyPlaceType.DESTINATION));

        assertThat(response.places()).hasSize(5);
        assertThat(response.places()).extracting(NearbyPlaceResponse::name).containsExactly("D1", "D2", "D3", "D4", "D5");
        assertThat(response.truncated()).isTrue();
        assertThat(response.limit()).isEqualTo(5);
    }

    @Test
    void search_flagsTruncation_whenASourceHitsTheCandidateCap() {
        List<Destination> capped = IntStream.rangeClosed(1, NearbyService.MAX_CANDIDATES)
                .mapToObj(i -> destination(i, "D" + i, 31.626, -7.989)).toList();
        when(destinationRepository.findInBox(anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(capped);

        assertThat(service.search(LAT, LON, null, 50, Set.of(NearbyPlaceType.DESTINATION)).truncated()).isTrue();
    }

    @Test
    void search_onlyQueriesTheRequestedTypes() {
        when(listingRepository.findInBox(any(), any(), anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(List.of());

        service.search(LAT, LON, null, null, List.of(NearbyPlaceType.RESTAURANT, NearbyPlaceType.ACTIVITY));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Collection<ListingType>> types = ArgumentCaptor.forClass(Collection.class);
        verify(listingRepository).findInBox(eq(ListingStatus.ACTIVE), types.capture(), anyDouble(), anyDouble(),
                anyDouble(), anyDouble(), any());
        assertThat(types.getValue()).containsExactlyInAnyOrder(ListingType.RESTAURANT, ListingType.ACTIVITY);
        verifyNoInteractions(destinationRepository, eventRepository);
    }

    @Test
    void search_eventsOnly_doesNotQueryOtherListings() {
        when(eventRepository.findUpcomingInBox(any(), any(), anyDouble(), anyDouble(), anyDouble(), anyDouble(), any()))
                .thenReturn(List.of());

        service.search(LAT, LON, null, null, Set.of(NearbyPlaceType.EVENT));

        verify(listingRepository, never()).findInBox(any(), any(), anyDouble(), anyDouble(), anyDouble(), anyDouble(),
                any());
        verifyNoInteractions(destinationRepository);
    }

    @Test
    void search_withoutResults_returnsAnEmptyList() {
        stubEmpty();
        NearbyResponse response = service.search(LAT, LON, 50, 50, null);
        assertThat(response.places()).isEmpty();
        assertThat(response.truncated()).isFalse();
    }

    // ---------- Validation ----------

    @ParameterizedTest
    @ValueSource(ints = {0, -1, 51, 1000})
    void radiusOutOfBounds_isBadRequest(int radius) {
        assertThatThrownBy(() -> service.search(LAT, LON, radius, null, null))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Le rayon doit être compris entre 1 et 50 km");
        verifyNoInteractions(destinationRepository, listingRepository, eventRepository);
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 50})
    void radiusBounds_areAccepted(int radius) {
        stubEmpty();
        assertThat(service.search(LAT, LON, radius, null, null).radiusKm()).isEqualTo(radius);
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 51})
    void limitOutOfBounds_isBadRequest(int limit) {
        assertThatThrownBy(() -> service.search(LAT, LON, null, limit, null))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Le nombre de résultats doit être compris entre 1 et 50");
    }

    @ParameterizedTest
    @CsvSource({"48.86, 2.35", "36.75, 3.06"})
    void positionOutsideMorocco_isBadRequest(double latitude, double longitude) {
        assertThatThrownBy(() -> service.search(latitude, longitude, null, null, null))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Exploration à proximité disponible uniquement pour une position au Maroc");
        verifyNoInteractions(destinationRepository, listingRepository, eventRepository);
    }

    @Test
    void invalidCoordinates_areBadRequest() {
        assertThatThrownBy(() -> service.search(null, LON, null, null, null)).isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> service.search(Double.NaN, LON, null, null, null))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(destinationRepository, listingRepository, eventRepository);
    }
}
