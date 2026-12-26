package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.CreateDestinationRequest;
import ma.moroccotravel.api.dto.DestinationResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.UpdateDestinationRequest;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.DestinationCategory;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.DestinationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DestinationServiceTest {

    @Mock
    private DestinationRepository repository;

    private DestinationService service;

    @BeforeEach
    void setUp() {
        service = new DestinationService(repository, new DestinationMapper());
    }

    @Test
    void create_savesDestinationAndReturnsResponse() {
        CreateDestinationRequest request = new CreateDestinationRequest("Jemaa el-Fna", "Place mythique", "Marrakech",
                "Marrakech-Safi", DestinationCategory.MEDINA, "https://img.example.com/jemaa.jpg", 31.6258, -7.9891);
        when(repository.existsByNameIgnoreCaseAndCityIgnoreCase("Jemaa el-Fna", "Marrakech")).thenReturn(false);
        when(repository.save(any(Destination.class))).thenAnswer(inv -> withId(inv.getArgument(0), 1L));

        DestinationResponse response = service.create(request);

        ArgumentCaptor<Destination> captor = ArgumentCaptor.forClass(Destination.class);
        verify(repository).save(captor.capture());
        assertThat(captor.getValue().getCategory()).isEqualTo(DestinationCategory.MEDINA);
        assertThat(response.id()).isEqualTo(1L);
        assertThat(response.name()).isEqualTo("Jemaa el-Fna");
        assertThat(response.latitude()).isEqualTo(31.6258);
    }

    @Test
    void create_throwsWhenSameNameAlreadyExistsInCity() {
        CreateDestinationRequest request = new CreateDestinationRequest("Jemaa el-Fna", "Place", "Marrakech",
                "Marrakech-Safi", DestinationCategory.MEDINA, null, null, null);
        when(repository.existsByNameIgnoreCaseAndCityIgnoreCase("Jemaa el-Fna", "Marrakech")).thenReturn(true);

        assertThatThrownBy(() -> service.create(request)).isInstanceOf(DuplicateResourceException.class);
        verify(repository, never()).save(any());
    }

    @Test
    void findById_returnsDestination() {
        when(repository.findById(1L)).thenReturn(Optional.of(destination(1L, "Chefchaouen")));

        assertThat(service.findById(1L).name()).isEqualTo("Chefchaouen");
    }

    @Test
    void findById_throwsWhenNotFound() {
        when(repository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.findById(99L))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("99");
    }

    // ---------- Pagination ----------

    @Test
    void findAll_returnsPageWithMetadata() {
        PageRequest pageable = PageRequest.of(0, 2, Sort.by("name"));
        Page<Destination> page = new PageImpl<>(
                List.of(destination(1L, "Chefchaouen"), destination(2L, "Merzouga")), pageable, 5);
        when(repository.findAll(any(Pageable.class))).thenReturn(page);

        PageResponse<DestinationResponse> result = service.findAll(pageable);

        assertThat(result.content()).extracting(DestinationResponse::name).containsExactly("Chefchaouen", "Merzouga");
        assertThat(result.number()).isZero();
        assertThat(result.size()).isEqualTo(2);
        assertThat(result.totalElements()).isEqualTo(5);
        assertThat(result.totalPages()).isEqualTo(3);
        assertThat(result.first()).isTrue();
        assertThat(result.last()).isFalse();
    }

    @Test
    void findAll_lastPageIsFlaggedAsLast() {
        PageRequest pageable = PageRequest.of(2, 2, Sort.by("name"));
        when(repository.findAll(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(destination(5L, "Tanger")), pageable, 5));

        PageResponse<DestinationResponse> result = service.findAll(pageable);

        assertThat(result.number()).isEqualTo(2);
        assertThat(result.first()).isFalse();
        assertThat(result.last()).isTrue();
    }

    @Test
    void findAll_returnsEmptyPageWhenNoDestination() {
        PageRequest pageable = PageRequest.of(0, 10, Sort.by("name"));
        when(repository.findAll(any(Pageable.class))).thenReturn(Page.empty(pageable));

        PageResponse<DestinationResponse> result = service.findAll(pageable);

        assertThat(result.content()).isEmpty();
        assertThat(result.totalElements()).isZero();
        assertThat(result.totalPages()).isZero();
        assertThat(result.first()).isTrue();
        assertThat(result.last()).isTrue();
    }

    @Test
    void findAll_appliesDefaultSortByNameWhenNoSortRequested() {
        when(repository.findAll(any(Pageable.class))).thenReturn(Page.empty());

        service.findAll(PageRequest.of(1, 10));

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(repository).findAll(captor.capture());
        assertThat(captor.getValue().getPageNumber()).isEqualTo(1);
        assertThat(captor.getValue().getPageSize()).isEqualTo(10);
        assertThat(captor.getValue().getSort()).isEqualTo(Sort.by(Sort.Order.asc("name"), Sort.Order.asc("id")));
    }

    @Test
    void findAll_keepsRequestedSort() {
        PageRequest pageable = PageRequest.of(0, 10, Sort.by(Sort.Direction.DESC, "createdAt"));
        when(repository.findAll(any(Pageable.class))).thenReturn(Page.empty(pageable));

        service.findAll(pageable);

        assertThat(capturedPageable().getSort())
                .isEqualTo(Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id")));
    }

    @Test
    void findAll_doesNotDuplicateIdWhenAlreadyRequested() {
        when(repository.findAll(any(Pageable.class))).thenReturn(Page.empty());

        service.findAll(PageRequest.of(2, 5, Sort.by(Sort.Order.asc("city"), Sort.Order.desc("id"))));

        Pageable passed = capturedPageable();
        assertThat(passed.getSort()).isEqualTo(Sort.by(Sort.Order.asc("city"), Sort.Order.desc("id")));
        assertThat(passed.getPageNumber()).isEqualTo(2);
        assertThat(passed.getPageSize()).isEqualTo(5);
    }

    private Pageable capturedPageable() {
        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(repository).findAll(captor.capture());
        return captor.getValue();
    }

    @Test
    void findAll_rejectsUnknownSortField() {
        PageRequest pageable = PageRequest.of(0, 10, Sort.by("password"));

        assertThatThrownBy(() -> service.findAll(pageable))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("password");
        verify(repository, never()).findAll(any(Pageable.class));
    }

    // ---------- Recherche paginée ----------

    @Test
    @SuppressWarnings("unchecked")
    void search_returnsPageWithMetadata() {
        PageRequest pageable = PageRequest.of(1, 2, Sort.by(Sort.Direction.DESC, "name"));
        when(repository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(destination(3L, "Essaouira")), pageable, 3));

        PageResponse<DestinationResponse> result =
                service.search("a", "Essaouira", null, DestinationCategory.BEACH, pageable);

        assertThat(result.content()).extracting(DestinationResponse::name).containsExactly("Essaouira");
        assertThat(result.number()).isEqualTo(1);
        assertThat(result.size()).isEqualTo(2);
        assertThat(result.totalElements()).isEqualTo(3);
        assertThat(result.totalPages()).isEqualTo(2);
        assertThat(result.first()).isFalse();
        assertThat(result.last()).isTrue();
    }

    @Test
    @SuppressWarnings("unchecked")
    void search_appliesDefaultSortByNameWhenNoSortRequested() {
        when(repository.findAll(any(Specification.class), any(Pageable.class))).thenReturn(Page.empty());

        service.search(null, "Fès", null, null, PageRequest.of(0, 10));

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(repository).findAll(any(Specification.class), captor.capture());
        assertThat(captor.getValue().getSort()).isEqualTo(Sort.by(Sort.Order.asc("name"), Sort.Order.asc("id")));
    }

    @Test
    @SuppressWarnings("unchecked")
    void search_returnsEmptyPageWhenNothingMatches() {
        PageRequest pageable = PageRequest.of(0, 10, Sort.by("name"));
        when(repository.findAll(any(Specification.class), any(Pageable.class))).thenReturn(Page.empty(pageable));

        PageResponse<DestinationResponse> result = service.search("introuvable", null, null, null, pageable);

        assertThat(result.content()).isEmpty();
        assertThat(result.totalElements()).isZero();
        assertThat(result.first()).isTrue();
        assertThat(result.last()).isTrue();
    }

    @Test
    @SuppressWarnings("unchecked")
    void search_rejectsUnknownSortField() {
        PageRequest pageable = PageRequest.of(0, 10, Sort.by("description"));

        assertThatThrownBy(() -> service.search(null, null, null, null, pageable))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("description");
        verify(repository, never()).findAll(any(Specification.class), any(Pageable.class));
    }

    @Test
    void update_modifiesExistingDestination() {
        Destination existing = destination(1L, "Ancien nom");
        when(repository.findById(1L)).thenReturn(Optional.of(existing));
        when(repository.existsByNameIgnoreCaseAndCityIgnoreCaseAndIdNot("Nouveau nom", "Fès", 1L)).thenReturn(false);
        when(repository.saveAndFlush(existing)).thenReturn(existing);
        UpdateDestinationRequest request = new UpdateDestinationRequest("Nouveau nom", "Nouvelle description", "Fès",
                "Fès-Meknès", DestinationCategory.HISTORICAL_SITE, null, 34.06, -4.97);

        DestinationResponse response = service.update(1L, request);

        assertThat(response.name()).isEqualTo("Nouveau nom");
        assertThat(response.city()).isEqualTo("Fès");
        assertThat(response.category()).isEqualTo(DestinationCategory.HISTORICAL_SITE);
    }

    @Test
    void update_throwsWhenNotFound() {
        when(repository.findById(99L)).thenReturn(Optional.empty());
        UpdateDestinationRequest request = new UpdateDestinationRequest("Nom", "Desc", "Fès", "Fès-Meknès",
                DestinationCategory.CITY, null, null, null);

        assertThatThrownBy(() -> service.update(99L, request)).isInstanceOf(ResourceNotFoundException.class);
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void delete_removesExistingDestination() {
        Destination existing = destination(1L, "Merzouga");
        when(repository.findById(1L)).thenReturn(Optional.of(existing));

        service.delete(1L);

        verify(repository).delete(existing);
    }

    @Test
    void delete_withAttachedData_returnsClearRefusal() {
        Destination existing = new Destination();
        when(repository.findById(1L)).thenReturn(Optional.of(existing));
        org.mockito.Mockito.doThrow(new org.springframework.dao.DataIntegrityViolationException("fk"))
                .when(repository).flush();

        assertThatThrownBy(() -> service.delete(1L))
                .isInstanceOf(ma.moroccotravel.api.exception.OperationNotAllowedException.class)
                .hasMessageContaining("encore rattachés");
    }

    @Test
    void delete_refusedByTheDatabase_namesTheAttachedServices_theOnlyBlockingCause() {
        Destination existing = new Destination();
        when(repository.findById(1L)).thenReturn(Optional.of(existing));
        org.mockito.Mockito.doThrow(new org.springframework.dao.DataIntegrityViolationException("fk_listing_destination"))
                .when(repository).flush();

        // Seule la FK des services (V4, sans ON DELETE) bloque : avis, favoris et itinéraires partent en cascade, et
        // désactiver un service ne suffit pas (la ligne reste en base).
        assertThatThrownBy(() -> service.delete(1L))
                .isInstanceOf(ma.moroccotravel.api.exception.OperationNotAllowedException.class)
                .hasMessage("Impossible de supprimer cette destination : des services (hébergements, restaurants, activités ou événements) y sont encore rattachés. Supprimez-les ou rattachez-les à une autre destination d'abord.")
                .hasMessageNotContaining("avis")
                .hasMessageNotContaining("désactivez");
    }

    @Test
    void delete_throwsWhenNotFound() {
        when(repository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.delete(99L)).isInstanceOf(ResourceNotFoundException.class);
        verify(repository, never()).delete(any(Destination.class));
    }

    private static Destination destination(Long id, String name) {
        Destination d = new Destination();
        d.setName(name);
        d.setDescription("Description");
        d.setCity("Ville");
        d.setRegion("Région");
        d.setCategory(DestinationCategory.CITY);
        return withId(d, id);
    }

    private static Destination withId(Destination d, Long id) {
        d.setId(id);
        return d;
    }
}
