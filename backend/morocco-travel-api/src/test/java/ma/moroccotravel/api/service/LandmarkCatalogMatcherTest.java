package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.repository.ActivityRepository;
import ma.moroccotravel.api.service.LandmarkCatalogMatcher.Entry;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Rapprochement d'un nom proposé par l'IA avec le catalogue : prudent (seuil, mots génériques, ex aequo). */
class LandmarkCatalogMatcherTest {

    private static final Entry KOUTOUBIA = new Entry(10L, "Mosquée Koutoubia", 1L, "Marrakech", "Marrakech");
    private static final Entry BAHIA = new Entry(11L, "Palais de la Bahia", 1L, "Marrakech", "Marrakech");
    private static final Entry HASSAN = new Entry(12L, "Mosquée Hassan II", 2L, "Casablanca", "Casablanca");
    private static final Entry BOU_INANIA_FES = new Entry(13L, "Médersa Bou Inania", 3L, "Fès", "Fès");
    private static final Entry BOU_INANIA_MEKNES = new Entry(14L, "Médersa Bou Inania", 4L, "Meknès", "Meknès");
    private static final List<Entry> CATALOG = List.of(KOUTOUBIA, BAHIA, HASSAN, BOU_INANIA_FES);

    @Test
    void normalize_removesAccentsAndPunctuation() {
        assertThat(LandmarkCatalogMatcher.normalize("  Médersa  Bou-Inânia, l'École ")).isEqualTo("medersa bou inania l ecole");
        assertThat(LandmarkCatalogMatcher.tokens("La Mosquée de la Koutoubia")).containsExactlyInAnyOrder("mosquee", "koutoubia");
    }

    @Test
    void sameName_withOrWithoutAccentsOrArticles_matches() {
        assertThat(LandmarkCatalogMatcher.best(CATALOG, "Mosquee de la Koutoubia", null)).contains(KOUTOUBIA);
        assertThat(LandmarkCatalogMatcher.best(CATALOG, "Palais Bahia", "Marrakech")).contains(BAHIA);
    }

    @Test
    void distinctiveWords_contained_match() {
        assertThat(LandmarkCatalogMatcher.best(CATALOG, "Koutoubia", "Marrakesh")).contains(KOUTOUBIA);
        assertThat(LandmarkCatalogMatcher.best(CATALOG, "Grande mosquée Hassan II de Casablanca", null)).contains(HASSAN);
    }

    @Test
    void genericWordsAlone_neverMatch() {
        assertThat(LandmarkCatalogMatcher.best(CATALOG, "Mosquée", null)).isEmpty();
        assertThat(LandmarkCatalogMatcher.best(CATALOG, "Palais royal", null)).isEmpty();
    }

    @Test
    void unrelatedName_doesNotMatch() {
        assertThat(LandmarkCatalogMatcher.best(CATALOG, "Tour Eiffel", "Paris")).isEmpty();
        assertThat(LandmarkCatalogMatcher.best(CATALOG, "  ", null)).isEmpty();
        assertThat(LandmarkCatalogMatcher.best(List.of(), "Koutoubia", null)).isEmpty();
    }

    @Test
    void homonyms_areSeparatedByCity_orLeftUnmatched() {
        List<Entry> catalog = List.of(BOU_INANIA_FES, BOU_INANIA_MEKNES);

        assertThat(LandmarkCatalogMatcher.best(catalog, "Médersa Bou Inania", "Meknès")).contains(BOU_INANIA_MEKNES);
        assertThat(LandmarkCatalogMatcher.best(catalog, "Médersa Bou Inania", "Fes")).contains(BOU_INANIA_FES);
        assertThat(LandmarkCatalogMatcher.best(catalog, "Médersa Bou Inania", null)).isEmpty();
    }

    @Test
    void match_readsOnlyActiveMonumentsAndCulturalSites_fromRepository() {
        ActivityRepository repository = mock(ActivityRepository.class);
        Destination marrakech = Fixtures.destination(1L);
        marrakech.setName("Marrakech");
        Activity koutoubia = Fixtures.activity(10L);
        koutoubia.setName("Mosquée Koutoubia");
        koutoubia.setActivityCategory(ActivityCategory.MONUMENT);
        koutoubia.setDestination(marrakech);
        when(repository.findLandmarks(eq(ListingStatus.ACTIVE), eq(LandmarkCatalogMatcher.CATEGORIES), any()))
                .thenReturn(List.of(koutoubia));

        var match = new LandmarkCatalogMatcher(repository).match("Koutoubia", "Marrakech");

        assertThat(match).hasValueSatisfying(m -> {
            assertThat(m.listingId()).isEqualTo(10L);
            assertThat(m.destinationId()).isEqualTo(1L);
            assertThat(m.destinationName()).isEqualTo("Marrakech");
        });
        verify(repository).findLandmarks(eq(ListingStatus.ACTIVE), eq(LandmarkCatalogMatcher.CATEGORIES), any());
    }

    @Test
    void match_blankName_readsNothing() {
        ActivityRepository repository = mock(ActivityRepository.class);

        assertThat(new LandmarkCatalogMatcher(repository).match(" ", "Fès")).isEqualTo(Optional.empty());
        verifyNoInteractions(repository);
    }
}
