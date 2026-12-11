package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.ItineraryItemRequest;
import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ReorderItemsRequest;
import ma.moroccotravel.api.entity.Itinerary;
import ma.moroccotravel.api.entity.ItineraryItem;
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

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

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

    private void owned(Itinerary itinerary) {
        when(itineraryRepository.findByIdAndUserId(10L, 7L)).thenReturn(Optional.of(itinerary));
    }

    @Test
    void create_refusesEndBeforeStart() {
        assertThatThrownBy(() -> service.create(7L, new ItineraryRequest("Circuit", null, END, START)))
                .isInstanceOf(InvalidRequestException.class);
        verify(itineraryRepository, never()).saveAndFlush(any());
    }

    @Test
    void create_refusesBeyondMaximumPerUser() {
        when(itineraryRepository.countByUserId(7L)).thenReturn((long) ItineraryService.MAX_ITINERARIES_PER_USER);

        assertThatThrownBy(() -> service.create(7L, new ItineraryRequest("Circuit", null, null, null)))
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
        ItineraryItemRequest request = new ItineraryItemRequest(1L, null, START.plusDays(1), 90, "  Visite  ");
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
        ItineraryItemRequest request = new ItineraryItemRequest(1L, null, END.plusDays(1), null, null);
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
                new ItineraryRequest("Circuit", null, START, END.minusDays(1))))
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
}
