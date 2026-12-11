package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.EventRequest;
import ma.moroccotravel.api.dto.EventResponse;
import ma.moroccotravel.api.dto.OpeningHoursRequest;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.OpeningHours;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.repository.EventRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import ma.moroccotravel.api.repository.ReservationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Règles communes du catalogue (via EventService) et horaires des restaurants. */
@ExtendWith(MockitoExtension.class)
class CatalogServiceTest {

    private static final LocalDate DAY = LocalDate.of(2027, 6, 20);

    @Mock
    private EventRepository eventRepository;
    @Mock
    private ListingRepository listingRepository;
    @Mock
    private ReservationRepository reservationRepository;
    @Mock
    private DestinationRepository destinationRepository;

    private EventService service;

    @BeforeEach
    void setUp() {
        service = new EventService(eventRepository, listingRepository, reservationRepository,
                new TargetResolver(destinationRepository, listingRepository), new ListingCommonMapper(new TargetMapper()));
    }

    private static EventRequest request(LocalDate start, LocalDate end) {
        return new EventRequest(1L, "  Festival Gnaoua  ", "Musiques du monde", null, 31.5, -9.77,
                null, null, EventCategory.FESTIVAL, start, end, LocalTime.of(20, 30, 15, 500), new BigDecimal("150.00"));
    }

    private static Event event(Long id, ListingStatus status) {
        Event event = new Event();
        event.setId(id);
        event.setName("Festival");
        event.setDescription("D");
        event.setDestination(Fixtures.destination(1L));
        event.setStatus(status);
        event.setEventCategory(EventCategory.FESTIVAL);
        event.setStartDate(DAY);
        event.setEndDate(DAY);
        return event;
    }

    @Test
    void create_linksDestination_trimsName_andDefaultsToActive() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));
        when(eventRepository.saveAndFlush(any(Event.class))).thenAnswer(inv -> inv.getArgument(0));

        EventResponse response = service.create(request(DAY, DAY.plusDays(3)));

        assertThat(response.name()).isEqualTo("Festival Gnaoua");
        assertThat(response.status()).isEqualTo(ListingStatus.ACTIVE);
        assertThat(response.destination().city()).isEqualTo("Marrakech");
        assertThat(response.startTime()).isEqualTo(LocalTime.of(20, 30, 15));
    }

    @Test
    void create_unknownDestination_isNotFound() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.create(request(DAY, DAY))).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void create_duplicateNameForDestinationAndType_isConflict() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));
        when(listingRepository.existsDuplicate(1L, ListingType.EVENT, "Festival Gnaoua", null)).thenReturn(true);

        assertThatThrownBy(() -> service.create(request(DAY, DAY))).isInstanceOf(DuplicateResourceException.class);
        verify(eventRepository, never()).saveAndFlush(any());
    }

    @Test
    void create_endBeforeStart_isRefused() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));

        assertThatThrownBy(() -> service.create(request(DAY, DAY.minusDays(1))))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void findById_inactive_isHiddenFromPublicButVisibleToAdmin() {
        when(eventRepository.findWithDestinationById(4L)).thenReturn(Optional.of(event(4L, ListingStatus.INACTIVE)));

        assertThatThrownBy(() -> service.findById(4L, false)).isInstanceOf(ResourceNotFoundException.class);
        assertThat(service.findById(4L, true).status()).isEqualTo(ListingStatus.INACTIVE);
    }

    @Test
    void delete_withReservations_isRefused() {
        Event event = event(4L, ListingStatus.ACTIVE);
        when(eventRepository.findWithDestinationById(4L)).thenReturn(Optional.of(event));
        when(reservationRepository.existsByListingId(4L)).thenReturn(true);

        assertThatThrownBy(() -> service.delete(4L)).isInstanceOf(OperationNotAllowedException.class);
        verify(eventRepository, never()).delete(any(Event.class));
    }

    @Test
    void search_refusesInvertedPeriod_andUnknownSortField() {
        assertThatThrownBy(() -> service.search(new ListingCriteria(null, null, null, null, null),
                null, DAY, DAY.minusDays(1), false, PageRequest.of(0, 10)))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> service.search(new ListingCriteria(null, null, null, null, null),
                null, null, null, false, PageRequest.of(0, 10, Sort.by("description"))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("Tri impossible");
        verify(eventRepository, never()).findAll(any(Specification.class), any(Pageable.class));
    }

    @Test
    void openingHours_sortedByWeekday_andInvalidSlotsRefused() {
        List<OpeningHours> hours = RestaurantService.toOpeningHours(List.of(
                new OpeningHoursRequest(DayOfWeek.SUNDAY, LocalTime.of(12, 0), LocalTime.of(15, 0)),
                new OpeningHoursRequest(DayOfWeek.MONDAY, LocalTime.of(19, 0), LocalTime.of(1, 0)),
                new OpeningHoursRequest(DayOfWeek.MONDAY, LocalTime.of(12, 0), LocalTime.of(15, 0))));
        assertThat(hours).extracting(OpeningHours::getDayOfWeek)
                .containsExactly(DayOfWeek.MONDAY, DayOfWeek.MONDAY, DayOfWeek.SUNDAY);
        assertThat(hours.getFirst().getOpensAt()).isEqualTo(LocalTime.of(12, 0));

        assertThatThrownBy(() -> RestaurantService.toOpeningHours(List.of(
                new OpeningHoursRequest(DayOfWeek.MONDAY, LocalTime.NOON, LocalTime.NOON))))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> RestaurantService.toOpeningHours(List.of(
                new OpeningHoursRequest(DayOfWeek.MONDAY, LocalTime.NOON, LocalTime.of(14, 0)),
                new OpeningHoursRequest(DayOfWeek.MONDAY, LocalTime.NOON, LocalTime.of(15, 0)))))
                .isInstanceOf(InvalidRequestException.class);
    }
}
