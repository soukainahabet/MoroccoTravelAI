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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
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
    /** Critère secondaire unique : garantit un ordre stable entre les pages en cas d'égalité. */
    private static final Sort TIE_BREAKER = Sort.by("id").ascending();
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
    }

    private Destination getExisting(Long id) {
        return repository.findById(id).orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
    }

    private PageResponse<DestinationResponse> toPageResponse(Page<Destination> page) {
        return PageResponse.from(page, mapper::toResponse);
    }

    /**
     * Applique le tri par défaut si aucun tri n'est demandé, refuse les champs de tri non autorisés
     * et ajoute "id" en dernier critère (s'il n'est pas déjà présent) pour une pagination stable.
     */
    private Pageable withValidatedSort(Pageable pageable) {
        Sort sort = pageable.getSort().isUnsorted() ? DEFAULT_SORT : pageable.getSort();
        for (Sort.Order order : sort) {
            if (!SORTABLE_FIELDS.contains(order.getProperty())) {
                throw new InvalidRequestException("Tri impossible sur le champ '%s'. Champs autorisés : %s"
                        .formatted(order.getProperty(), String.join(", ", SORTABLE_FIELDS.stream().sorted().toList())));
            }
        }
        if (sort.getOrderFor("id") == null) {
            sort = sort.and(TIE_BREAKER);
        }
        return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), sort);
    }

    private DuplicateResourceException duplicate(String name, String city) {
        return new DuplicateResourceException(
                "Une destination nommée '%s' existe déjà à %s".formatted(name.trim(), city.trim()));
    }
}
