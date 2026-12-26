package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.CreateDestinationRequest;
import ma.moroccotravel.api.dto.DestinationResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.UpdateDestinationRequest;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.DestinationCategory;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.DestinationRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Stream;

import static ma.moroccotravel.api.repository.DestinationSpecifications.categoryEquals;
import static ma.moroccotravel.api.repository.DestinationSpecifications.cityEquals;
import static ma.moroccotravel.api.repository.DestinationSpecifications.nameContains;
import static ma.moroccotravel.api.repository.DestinationSpecifications.regionEquals;

@Service
@Transactional(readOnly = true)
public class DestinationService {

    private static final String RESOURCE = "Destination";
    private static final Sort DEFAULT_SORT = Sort.by("name").ascending();
    /** Champs autorisés pour le tri : évite les erreurs 500 et le tri sur des colonnes non prévues. */
    static final Set<String> SORTABLE_FIELDS = Set.of("id", "name", "city", "region", "category", "createdAt", "updatedAt");

    private final DestinationRepository repository;
    private final DestinationMapper mapper;

    public DestinationService(DestinationRepository repository, DestinationMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    @Transactional
    public DestinationResponse create(CreateDestinationRequest request) {
        if (repository.existsByNameIgnoreCaseAndCityIgnoreCase(request.name().trim(), request.city().trim())) {
            throw duplicate(request.name(), request.city());
        }
        Destination saved = repository.save(mapper.toEntity(request));
        return mapper.toResponse(saved);
    }

    /** Liste paginée. Sans tri demandé, les destinations sont triées par nom croissant. */
    public PageResponse<DestinationResponse> findAll(Pageable pageable) {
        return toPageResponse(repository.findAll(withValidatedSort(pageable)));
    }

    public DestinationResponse findById(Long id) {
        return mapper.toResponse(getExisting(id));
    }

    /**
     * Recherche multicritère paginée : les critères absents sont ignorés, les critères présents
     * sont combinés (ET). Mêmes règles de pagination et de tri que {@link #findAll(Pageable)}.
     */
    public PageResponse<DestinationResponse> search(String name, String city, String region,
                                                    DestinationCategory category, Pageable pageable) {
        List<Specification<Destination>> criteria = Stream.of(
                        nameContains(name), cityEquals(city), regionEquals(region), categoryEquals(category))
                .filter(Objects::nonNull)
                .toList();
        return toPageResponse(repository.findAll(Specification.allOf(criteria), withValidatedSort(pageable)));
    }

    @Transactional
    public DestinationResponse update(Long id, UpdateDestinationRequest request) {
        Destination destination = getExisting(id);
        if (repository.existsByNameIgnoreCaseAndCityIgnoreCaseAndIdNot(request.name().trim(), request.city().trim(), id)) {
            throw duplicate(request.name(), request.city());
        }
        mapper.updateEntity(destination, request);
        // Entité "managed" : le dirty checking JPA persiste les modifications au commit.
        // saveAndFlush force l'écriture immédiate pour retourner un updatedAt à jour.
        return mapper.toResponse(repository.saveAndFlush(destination));
    }

    @Transactional
    public void delete(Long id) {
        repository.delete(getExisting(id));
        try {
            // Écriture immédiate : le seul refus possible de la base, la FK `fk_listing_destination` (V4, sans
            // ON DELETE) des services rattachés, est traduit ici en message clair plutôt qu'au commit. Médias, avis,
            // favoris, étapes de programme et destinations secondaires partent en cascade ; la destination principale
            // des itinéraires passe à NULL (V5, V6, V7, V11, V12).
            repository.flush();
        } catch (DataIntegrityViolationException e) {
            throw new OperationNotAllowedException("Impossible de supprimer cette destination : des services "
                    + "(hébergements, restaurants, activités ou événements) y sont encore rattachés. Supprimez-les ou "
                    + "rattachez-les à une autre destination d'abord.");
        }
    }

    private Destination getExisting(Long id) {
        return repository.findById(id).orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
    }

    private PageResponse<DestinationResponse> toPageResponse(Page<Destination> page) {
        return PageResponse.from(page, mapper::toResponse);
    }

    private Pageable withValidatedSort(Pageable pageable) {
        return PageableSupport.withValidatedSort(pageable, SORTABLE_FIELDS, DEFAULT_SORT);
    }

    private DuplicateResourceException duplicate(String name, String city) {
        return new DuplicateResourceException(
                "Une destination nommée '%s' existe déjà à %s".formatted(name.trim(), city.trim()));
    }
}
