package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.ListingPayload;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.ListingRepository;
import ma.moroccotravel.api.repository.ListingTypeRepository;
import ma.moroccotravel.api.repository.ReservationRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Stream;

import static ma.moroccotravel.api.repository.ListingSpecifications.attributeEquals;
import static ma.moroccotravel.api.repository.ListingSpecifications.cityEquals;
import static ma.moroccotravel.api.repository.ListingSpecifications.destinationIdEquals;
import static ma.moroccotravel.api.repository.ListingSpecifications.isActive;
import static ma.moroccotravel.api.repository.ListingSpecifications.nameContains;
import static ma.moroccotravel.api.repository.ListingSpecifications.regionEquals;

/**
 * Règles communes aux quatre modules du catalogue (hébergements, restaurants, activités, événements) :
 * rattachement obligatoire à une destination existante, unicité (destination, type, nom), visibilité publique
 * limitée aux services actifs, suppression refusée s'il existe des demandes de réservation.
 *
 * @param <E> entité du type de service
 * @param <Q> requête d'écriture
 * @param <R> réponse
 */
@Transactional(readOnly = true)
public abstract class ListingCatalogService<E extends Listing, Q extends ListingPayload, R> {

    static final Set<String> COMMON_SORTABLE_FIELDS = Set.of("id", "name", "createdAt", "updatedAt");

    private final ListingTypeRepository<E> repository;
    private final ListingRepository listingRepository;
    private final ReservationRepository reservationRepository;
    private final TargetResolver targetResolver;
    protected final ListingCommonMapper commonMapper;
    private final ListingType type;
    private final String resourceName;
    private final Set<String> sortableFields;
    private final Sort defaultSort;

    protected ListingCatalogService(ListingTypeRepository<E> repository, ListingRepository listingRepository,
                                    ReservationRepository reservationRepository, TargetResolver targetResolver,
                                    ListingCommonMapper commonMapper, ListingType type, String resourceName,
                                    Set<String> extraSortableFields, Sort defaultSort) {
        this.repository = repository;
        this.listingRepository = listingRepository;
        this.reservationRepository = reservationRepository;
        this.targetResolver = targetResolver;
        this.commonMapper = commonMapper;
        this.type = type;
        this.resourceName = resourceName;
        Set<String> fields = new HashSet<>(COMMON_SORTABLE_FIELDS);
        fields.addAll(extraSortableFields);
        this.sortableFields = Set.copyOf(fields);
        this.defaultSort = defaultSort;
    }

    /** Nouvelle entité vide du type géré. */
    protected abstract E newEntity();

    /** Valide les règles propres au type puis applique ses champs spécifiques. */
    protected abstract void applyDetails(E entity, Q request);

    protected abstract R toResponse(E entity);

    @Transactional
    public R create(Q request) {
        Destination destination = targetResolver.destination(request.destinationId());
        checkNotDuplicate(destination.getId(), request.name(), null);
        E entity = newEntity();
        commonMapper.applyCommon(entity, request, destination);
        applyDetails(entity, request);
        return toResponse(repository.saveAndFlush(entity));
    }

    /** Détail d'un service : un service inactif n'est visible que par un administrateur. */
    public R findById(Long id, boolean admin) {
        E entity = repository.findWithDestinationById(id)
                .filter(found -> admin || found.isActive())
                .orElseThrow(() -> notFound(id));
        return toResponse(entity);
    }

    @Transactional
    public R update(Long id, Q request) {
        E entity = getExisting(id);
        Destination destination = targetResolver.destination(request.destinationId());
        checkNotDuplicate(destination.getId(), request.name(), id);
        commonMapper.applyCommon(entity, request, destination);
        applyDetails(entity, request);
        return toResponse(repository.saveAndFlush(entity));
    }

    /**
     * Supprime le service et, en cascade (base), ses médias, avis, favoris et étapes d'itinéraire.
     * Refusé s'il existe des demandes de réservation : l'historique est conservé, il faut désactiver le service.
     */
    @Transactional
    public void delete(Long id) {
        E entity = getExisting(id);
        if (reservationRepository.existsByListingId(id)) {
            throw new OperationNotAllowedException(
                    "Ce service a des demandes de réservation : désactivez-le (statut INACTIVE) au lieu de le supprimer");
        }
        repository.delete(entity);
    }

    /**
     * Recherche paginée : critères communs + critères propres au type (null = ignoré).
     * Le public ne voit que les services actifs ; un administrateur peut filtrer par statut.
     */
    protected PageResponse<R> search(ListingCriteria criteria, List<Specification<E>> typeCriteria, boolean admin,
                                     Pageable pageable) {
        List<Specification<E>> common = Arrays.asList(
                destinationIdEquals(criteria.destinationId()),
                nameContains(criteria.name()),
                cityEquals(criteria.city()),
                regionEquals(criteria.region()),
                admin ? attributeEquals("status", criteria.status()) : isActive());
        List<Specification<E>> all = new ArrayList<>();
        Stream.concat(common.stream(), typeCriteria.stream()).filter(Objects::nonNull).forEach(all::add);
        Pageable validated = PageableSupport.withValidatedSort(pageable, sortableFields, defaultSort);
        return PageResponse.from(repository.findAll(Specification.allOf(all), validated), this::toResponse);
    }

    private E getExisting(Long id) {
        return repository.findWithDestinationById(id).orElseThrow(() -> notFound(id));
    }

    private void checkNotDuplicate(Long destinationId, String name, Long excludedId) {
        if (listingRepository.existsDuplicate(destinationId, type, name.trim(), excludedId)) {
            throw new DuplicateResourceException(
                    "Un élément de ce type nommé '%s' existe déjà pour cette destination".formatted(name.trim()));
        }
    }

    private ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException(resourceName, id);
    }
}
