package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.TestDatabaseGuard;
import ma.moroccotravel.api.dto.DestinationResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.DestinationCategory;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.service.DestinationMapper;
import ma.moroccotravel.api.service.DestinationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.context.ActiveProfiles;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static ma.moroccotravel.api.entity.DestinationCategory.BEACH;
import static ma.moroccotravel.api.entity.DestinationCategory.HISTORICAL_SITE;
import static ma.moroccotravel.api.entity.DestinationCategory.MEDINA;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Vérifie sur la vraie base MySQL que les Specifications, la pagination et le tri
 * produisent les bons résultats (ce qu'un mock ne peut pas prouver).
 * <p>
 * Sécurité des données :
 * <ul>
 *   <li>@DataJpaTest est transactionnel : tout est annulé (rollback) après chaque test ;</li>
 *   <li>profil "test" : base dédiée morocco_travel_db_test (schéma posé par Flyway) ;</li>
 *   <li>{@link TestDatabaseGuard} : refuse de démarrer sur toute autre base, avant la moindre connexion ;</li>
 *   <li>une région unique par exécution isole les données de test des données existantes.</li>
 * </ul>
 */
@DataJpaTest
@ActiveProfiles("test")
@Import(TestDatabaseGuard.class)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class DestinationPaginationIntegrationTest {

    private final String region = "TEST-" + UUID.randomUUID();

    @Autowired
    private DestinationRepository repository;

    private DestinationService service;

    @BeforeEach
    void setUp() {
        service = new DestinationService(repository, new DestinationMapper());
        save("Agadir Beach", "Agadir", BEACH);
        save("Bab Mansour", "Meknès", HISTORICAL_SITE);
        save("Chellah", "Rabat", HISTORICAL_SITE);
        save("Dar Batha", "Fès", MEDINA);
        save("Essaouira Beach", "Essaouira", BEACH);
        repository.flush();
    }

    // ---------- Recherche ----------

    @Test
    void search_paginatesAcrossSeveralPages() {
        PageRequest firstPage = PageRequest.of(0, 2, Sort.by("name"));

        PageResponse<DestinationResponse> page0 = service.search(null, null, region, null, firstPage);
        PageResponse<DestinationResponse> page1 = service.search(null, null, region, null, firstPage.withPage(1));
        PageResponse<DestinationResponse> page2 = service.search(null, null, region, null, firstPage.withPage(2));

        assertThat(page0.content()).extracting(DestinationResponse::name).containsExactly("Agadir Beach", "Bab Mansour");
        assertThat(page1.content()).extracting(DestinationResponse::name).containsExactly("Chellah", "Dar Batha");
        assertThat(page2.content()).extracting(DestinationResponse::name).containsExactly("Essaouira Beach");
        assertThat(page0.totalElements()).isEqualTo(5);
        assertThat(page0.totalPages()).isEqualTo(3);
        assertThat(page0.first()).isTrue();
        assertThat(page0.last()).isFalse();
        assertThat(page1.first()).isFalse();
        assertThat(page1.last()).isFalse();
        assertThat(page2.last()).isTrue();
    }

    @Test
    void search_sortsDescending() {
        PageResponse<DestinationResponse> result = service.search(null, null, region, null,
                PageRequest.of(0, 3, Sort.by(Sort.Direction.DESC, "name")));

        assertThat(result.content()).extracting(DestinationResponse::name)
                .containsExactly("Essaouira Beach", "Dar Batha", "Chellah");
    }

    @Test
    void search_sortsAscendingOnAnotherField() {
        PageResponse<DestinationResponse> result = service.search(null, null, region, null,
                PageRequest.of(0, 10, Sort.by(Sort.Direction.ASC, "city")));

        assertThat(result.content()).extracting(DestinationResponse::city)
                .containsExactly("Agadir", "Essaouira", "Fès", "Meknès", "Rabat");
    }

    @Test
    void search_appliesDefaultSortByNameWhenUnsorted() {
        PageResponse<DestinationResponse> result = service.search(null, null, region, null, PageRequest.of(0, 10));

        assertThat(result.content()).extracting(DestinationResponse::name)
                .containsExactly("Agadir Beach", "Bab Mansour", "Chellah", "Dar Batha", "Essaouira Beach");
    }

    @Test
    void search_combinesFiltersWithPagination() {
        PageRequest pageable = PageRequest.of(0, 1, Sort.by(Sort.Direction.DESC, "name"));

        PageResponse<DestinationResponse> page0 = service.search("beach", null, region, BEACH, pageable);
        PageResponse<DestinationResponse> page1 = service.search("beach", null, region, BEACH, pageable.withPage(1));

        assertThat(page0.totalElements()).isEqualTo(2);
        assertThat(page0.totalPages()).isEqualTo(2);
        assertThat(page0.content()).extracting(DestinationResponse::name).containsExactly("Essaouira Beach");
        assertThat(page1.content()).extracting(DestinationResponse::name).containsExactly("Agadir Beach");
        assertThat(page1.last()).isTrue();
    }

    @Test
    void search_combinesAllFilters() {
        PageResponse<DestinationResponse> result =
                service.search("chel", "rabat", region, HISTORICAL_SITE, PageRequest.of(0, 10));

        assertThat(result.content()).extracting(DestinationResponse::name).containsExactly("Chellah");
        assertThat(result.totalElements()).isEqualTo(1);
    }

    @Test
    void search_returnsEmptyPageWhenNothingMatches() {
        PageResponse<DestinationResponse> result =
                service.search(null, "Agadir", region, MEDINA, PageRequest.of(0, 10));

        assertThat(result.content()).isEmpty();
        assertThat(result.totalElements()).isZero();
        assertThat(result.totalPages()).isZero();
        assertThat(result.first()).isTrue();
        assertThat(result.last()).isTrue();
    }

    @Test
    void search_returnsEmptyContentBeyondLastPage() {
        PageResponse<DestinationResponse> result =
                service.search(null, null, region, null, PageRequest.of(10, 2));

        assertThat(result.content()).isEmpty();
        assertThat(result.totalElements()).isEqualTo(5);
        assertThat(result.number()).isEqualTo(10);
        assertThat(result.last()).isTrue();
    }

    @Test
    void search_paginationIsStableWhenSortValuesAreEqual() {
        // 5 destinations, seulement 3 catégories distinctes : sans critère secondaire, l'ordre
        // des ex aequo n'est pas garanti et un élément pourrait apparaître sur deux pages.
        PageRequest pageable = PageRequest.of(0, 2, Sort.by("category"));
        List<DestinationResponse> all = new ArrayList<>();
        for (int page = 0; page < 3; page++) {
            all.addAll(service.search(null, null, region, null, pageable.withPage(page)).content());
        }

        assertThat(all).extracting(DestinationResponse::id).doesNotHaveDuplicates().hasSize(5);
        // EnumType.STRING : la base trie les catégories par ordre alphabétique
        assertThat(all).extracting(DestinationResponse::category)
                .containsExactly(BEACH, BEACH, HISTORICAL_SITE, HISTORICAL_SITE, MEDINA);
        // Ex aequo départagés par id croissant
        assertThat(all.get(0).id()).isLessThan(all.get(1).id());
        assertThat(all.get(2).id()).isLessThan(all.get(3).id());
    }

    @Test
    void search_rejectsUnknownSortField() {
        assertThatThrownBy(() -> service.search(null, null, region, null, PageRequest.of(0, 10, Sort.by("foo"))))
                .isInstanceOf(InvalidRequestException.class);
    }

    // ---------- Liste complète ----------

    @Test
    void findAll_returnsPageSortedByNameWithMetadata() {
        // La base peut contenir d'autres destinations : on vérifie la cohérence, pas des valeurs exactes.
        PageResponse<DestinationResponse> result = service.findAll(PageRequest.of(0, 3));

        assertThat(result.content()).hasSizeLessThanOrEqualTo(3);
        assertThat(result.size()).isEqualTo(3);
        assertThat(result.totalElements()).isGreaterThanOrEqualTo(5);
        assertThat(result.totalPages()).isEqualTo((int) Math.ceil(result.totalElements() / 3.0));
        assertThat(result.first()).isTrue();
        assertThat(result.content()).extracting(DestinationResponse::name)
                .isSortedAccordingTo(String.CASE_INSENSITIVE_ORDER);
    }

    private void save(String name, String city, DestinationCategory category) {
        Destination destination = new Destination();
        destination.setName(name);
        destination.setDescription("Destination de test");
        destination.setCity(city);
        destination.setRegion(region);
        destination.setCategory(category);
        repository.save(destination);
    }
}
