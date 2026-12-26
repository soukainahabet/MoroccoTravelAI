package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.AiProperties;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.TravelTheme;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;

import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Chargement du catalogue de l'assistant : lecture plafonnée, décompte, sélection (dépôts simulés). */
@ExtendWith(MockitoExtension.class)
class AssistantCatalogLoaderTest {

    private static final LocalDate START = LocalDate.of(2027, 1, 10);
    private static final LocalDate END = LocalDate.of(2027, 1, 12);

    @Mock
    private DestinationRepository destinationRepository;
    @Mock
    private ListingRepository listingRepository;

    private AssistantCatalogLoader loader;

    @BeforeEach
    void setUp() {
        loader = new AssistantCatalogLoader(new AiProperties(true, "", "claude-opus-5-5", "medium", 16000,
                Duration.ofSeconds(120), 150), destinationRepository, listingRepository);
    }

    private static List<Listing> excursions(long count) {
        return LongStream.rangeClosed(1, count).<Listing>mapToObj(Fixtures::activity).toList();
    }

    private void eligible(List<Listing> rows) {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(Fixtures.destination(1L)));
        when(listingRepository.findAssistantEligible(eq(1L), eq(ListingStatus.ACTIVE), eq(ListingType.EVENT), eq(START),
                eq(END), any())).thenReturn(rows);
    }

    @Test
    void load_readsAtMost1001EligibleRows_activeOnly_withTheStayDates() {
        eligible(excursions(3));

        loader.load(1L, START, END, null, null);

        ArgumentCaptor<Pageable> page = ArgumentCaptor.forClass(Pageable.class);
        verify(listingRepository).findAssistantEligible(eq(1L), eq(ListingStatus.ACTIVE), eq(ListingType.EVENT),
                eq(START), eq(END), page.capture());
        assertThat(page.getValue().getPageNumber()).isZero();
        assertThat(page.getValue().getPageSize()).isEqualTo(1001);
    }

    @Test
    void load_1000Eligible_knowsTheExactCount_andSelects150ById() {
        eligible(excursions(1000));

        AssistantCatalogLoader.Context context = loader.load(1L, START, END, null, null);

        assertThat(context.eligibleCount()).isEqualTo(1000);
        assertThat(context.eligibleCapReached()).isFalse();
        assertThat(context.eligible()).hasSize(1000);
        assertThat(context.catalog()).hasSize(150);
        assertThat(context.catalog().keySet()).containsExactlyElementsOf(LongStream.rangeClosed(1, 150).boxed().toList());
        assertThat(context.truncated()).isTrue();
    }

    @Test
    void load_1001Rows_capReached_countUnknown_keeps1000() {
        eligible(excursions(1001));

        AssistantCatalogLoader.Context context = loader.load(1L, START, END, null, null);

        assertThat(context.eligibleCapReached()).isTrue();
        assertThat(context.eligibleCount()).isNull(); // jamais inventé
        assertThat(context.eligible()).hasSize(1000).doesNotContainKey(1001L);
        assertThat(context.catalog()).hasSize(150);
    }

    @Test
    void load_smallCatalog_isNotTruncated() {
        eligible(excursions(149));

        AssistantCatalogLoader.Context context = loader.load(1L, START, END, null, null);

        assertThat(context.eligibleCount()).isEqualTo(149);
        assertThat(context.catalog()).hasSize(149);
        assertThat(context.truncated()).isFalse();
    }

    @Test
    void load_passesThemeAndStandingToTheRanking() {
        List<Listing> rows = new ArrayList<>(excursions(150));
        Activity museum = Fixtures.activity(151L);
        museum.setActivityCategory(ActivityCategory.MUSEUM);
        rows.add(museum);
        eligible(rows);

        assertThat(loader.load(1L, START, END, null, null).catalog()).doesNotContainKey(151L);
        assertThat(loader.load(1L, START, END, TravelTheme.HISTORY_HERITAGE, null).catalog())
                .hasSize(150).containsKey(151L);
    }

    @Test
    void load_stillDropsAnEventOutsideTheStay_andAnEventWithoutStartDate() {
        Event during = event(2L, START.plusDays(1), null); // fin absente = début
        Event before = event(3L, START.minusDays(5), START.minusDays(1));
        Event noStart = event(4L, null, null);
        eligible(List.of(Fixtures.activity(1L), during, before, noStart));

        AssistantCatalogLoader.Context context = loader.load(1L, START, END, null, null);

        assertThat(context.eligible().keySet()).containsExactly(1L, 2L);
        assertThat(context.catalog().keySet()).containsExactly(1L, 2L);
    }

    @Test
    void load_unknownDestination_isNotFound_withoutReadingTheCatalog() {
        when(destinationRepository.findById(9L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> loader.load(9L, START, END, TravelTheme.CULINARY_SAFARI, null))
                .isInstanceOf(ResourceNotFoundException.class);
        verifyNoInteractions(listingRepository);
    }

    private static Event event(long id, LocalDate start, LocalDate end) {
        Event event = new Event();
        event.setId(id);
        event.setName("Événement " + id);
        event.setEventCategory(EventCategory.FESTIVAL);
        event.setStartDate(start);
        event.setEndDate(end);
        return event;
    }
}
