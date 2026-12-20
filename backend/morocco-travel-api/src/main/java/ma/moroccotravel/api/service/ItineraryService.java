package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.DestinationSummary;
import ma.moroccotravel.api.dto.ItineraryItemRequest;
import ma.moroccotravel.api.dto.ItineraryItemResponse;
import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.dto.ItinerarySummaryResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.ReorderItemsRequest;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Itinerary;
import ma.moroccotravel.api.entity.ItineraryItem;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.MealType;
import ma.moroccotravel.api.entity.TravelerProfile;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.ItineraryItemRepository;
import ma.moroccotravel.api.repository.ItineraryRepository;
import ma.moroccotravel.api.repository.UserRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Itinéraires personnels. Chaque opération vérifie le propriétaire : l'itinéraire d'un autre utilisateur
 * est traité comme introuvable (404), sans révéler son existence.
 * Les étapes sont numérotées 0..n-1 sans trou ; un ajout se place en dernier.
 */
@Service
@Transactional(readOnly = true)
public class ItineraryService {

    static final int MAX_ITINERARIES_PER_USER = 50;
    static final int MAX_ITEMS_PER_ITINERARY = 100;
    static final Set<String> SORTABLE_FIELDS = Set.of("id", "title", "startDate", "createdAt", "updatedAt");
    private static final Sort DEFAULT_SORT = Sort.by("createdAt").descending();
    private static final String RESOURCE = "Itinéraire";
    private static final String ITEM_RESOURCE = "Étape";

    private final ItineraryRepository itineraryRepository;
    private final ItineraryItemRepository itemRepository;
    private final UserRepository userRepository;
    private final TargetResolver targetResolver;
    private final TargetMapper targetMapper;

    public ItineraryService(ItineraryRepository itineraryRepository, ItineraryItemRepository itemRepository,
                            UserRepository userRepository, TargetResolver targetResolver, TargetMapper targetMapper) {
        this.itineraryRepository = itineraryRepository;
        this.itemRepository = itemRepository;
        this.userRepository = userRepository;
        this.targetResolver = targetResolver;
        this.targetMapper = targetMapper;
    }

    @Transactional
    public ItineraryResponse create(Long userId, ItineraryRequest request) {
        checkDates(request.startDate(), request.endDate());
        checkTravelers(request.travelerProfile(), request.travelerCount());
        if (itineraryRepository.countByUserId(userId) >= MAX_ITINERARIES_PER_USER) {
            throw new OperationNotAllowedException(
                    "Nombre maximal d'itinéraires atteint (%d)".formatted(MAX_ITINERARIES_PER_USER));
        }
        Itinerary itinerary = new Itinerary();
        itinerary.setUser(userRepository.getReferenceById(userId));
        apply(itinerary, request, mainDestination(request));
        return toResponse(itineraryRepository.saveAndFlush(itinerary));
    }

    public PageResponse<ItinerarySummaryResponse> findMine(Long userId, Pageable pageable) {
        Pageable validated = PageableSupport.withValidatedSort(pageable, SORTABLE_FIELDS, DEFAULT_SORT);
        return PageResponse.from(itineraryRepository.findByUserId(userId, validated), ItineraryService::toSummary);
    }

    public ItineraryResponse findMine(Long userId, Long id) {
        return toResponse(getOwned(userId, id));
    }

    /** Les nouvelles dates doivent encore contenir les dates de visite des étapes existantes. */
    @Transactional
    public ItineraryResponse update(Long userId, Long id, ItineraryRequest request) {
        checkDates(request.startDate(), request.endDate());
        checkTravelers(request.travelerProfile(), request.travelerCount());
        Itinerary itinerary = getOwned(userId, id);
        for (ItineraryItem item : itinerary.getItems()) {
            checkVisitDate(item.getVisitDate(), request.startDate(), request.endDate());
        }
        apply(itinerary, request, mainDestination(request));
        return toResponse(itineraryRepository.saveAndFlush(itinerary));
    }

    @Transactional
    public void delete(Long userId, Long id) {
        itineraryRepository.delete(getOwned(userId, id));
    }

    // ---------- Étapes ----------

    @Transactional
    public ItineraryResponse addItem(Long userId, Long id, ItineraryItemRequest request) {
        Itinerary itinerary = getOwned(userId, id);
        if (itinerary.getItems().size() >= MAX_ITEMS_PER_ITINERARY) {
            throw new OperationNotAllowedException(
                    "Nombre maximal d'étapes atteint (%d)".formatted(MAX_ITEMS_PER_ITINERARY));
        }
        Target target = targetResolver.resolve(request);
        checkVisitDate(request.visitDate(), itinerary.getStartDate(), itinerary.getEndDate());
        checkMeal(request.mealType(), target);
        ItineraryItem item = new ItineraryItem();
        item.setItinerary(itinerary);
        item.setPosition(itinerary.getItems().size());
        applyItem(item, target, request);
        itinerary.getItems().add(item);
        return toResponse(itineraryRepository.saveAndFlush(itinerary));
    }

    /**
     * Modifie une étape. Changer de cible exige une cible valide (service actif) ; conserver la même cible
     * reste possible même si le service a été désactivé entre-temps.
     */
    @Transactional
    public ItineraryResponse updateItem(Long userId, Long id, Long itemId, ItineraryItemRequest request) {
        Itinerary itinerary = getOwned(userId, id);
        ItineraryItem item = findItem(itinerary, itemId);
        Target target = sameTarget(item, request)
                ? new Target(item.getDestination(), item.getListing())
                : targetResolver.resolve(request);
        checkVisitDate(request.visitDate(), itinerary.getStartDate(), itinerary.getEndDate());
        checkMeal(request.mealType(), target);
        applyItem(item, target, request);
        return toResponse(itineraryRepository.saveAndFlush(itinerary));
    }

    @Transactional
    public ItineraryResponse removeItem(Long userId, Long id, Long itemId) {
        Itinerary itinerary = getOwned(userId, id);
        itinerary.getItems().remove(findItem(itinerary, itemId));
        renumber(itinerary.getItems());
        return toResponse(itineraryRepository.saveAndFlush(itinerary));
    }

    /** Nouvel ordre : la liste doit contenir chaque étape de l'itinéraire exactement une fois. */
    @Transactional
    public ItineraryResponse reorderItems(Long userId, Long id, ReorderItemsRequest request) {
        Itinerary itinerary = getOwned(userId, id);
        Map<Long, ItineraryItem> byId = itinerary.getItems().stream()
                .collect(Collectors.toMap(ItineraryItem::getId, Function.identity()));
        List<Long> order = request.itemIds();
        if (order.size() != byId.size() || !byId.keySet().equals(new HashSet<>(order))) {
            throw new InvalidRequestException(
                    "L'ordre doit contenir chaque étape de l'itinéraire exactement une fois");
        }
        for (int position = 0; position < order.size(); position++) {
            byId.get(order.get(position)).setPosition(position);
        }
        return toResponse(itineraryRepository.saveAndFlush(itinerary));
    }

    // ---------- Interne ----------

    private Itinerary getOwned(Long userId, Long id) {
        return itineraryRepository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
    }

    private static ItineraryItem findItem(Itinerary itinerary, Long itemId) {
        return itinerary.getItems().stream()
                .filter(item -> item.getId().equals(itemId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException(ITEM_RESOURCE, itemId));
    }

    private static boolean sameTarget(ItineraryItem item, ItineraryItemRequest request) {
        Long currentDestination = item.getDestination() == null ? null : item.getDestination().getId();
        Long currentListing = item.getListing() == null ? null : item.getListing().getId();
        return (request.destinationId() != null || request.listingId() != null)
                && Objects.equals(currentDestination, request.destinationId())
                && Objects.equals(currentListing, request.listingId());
    }

    private static void renumber(List<ItineraryItem> items) {
        List<ItineraryItem> ordered = items.stream()
                .sorted((a, b) -> Integer.compare(a.getPosition(), b.getPosition()))
                .toList();
        for (int position = 0; position < ordered.size(); position++) {
            ordered.get(position).setPosition(position);
        }
    }

    /** Destination principale du séjour : doit exister (404 sinon). */
    private Destination mainDestination(ItineraryRequest request) {
        return request.mainDestinationId() == null ? null : targetResolver.destination(request.mainDestinationId());
    }

    private static void apply(Itinerary itinerary, ItineraryRequest request, Destination mainDestination) {
        itinerary.setTitle(request.title().trim());
        itinerary.setDescription(ListingCommonMapper.trimToNull(request.description()));
        itinerary.setStartDate(request.startDate());
        itinerary.setEndDate(request.endDate());
        itinerary.setTravelerProfile(request.travelerProfile());
        itinerary.setTravelerCount(request.travelerCount() != null
                ? request.travelerCount()
                : impliedTravelerCount(request.travelerProfile()));
        itinerary.setBudget(request.budget());
        itinerary.setMainDestination(mainDestination);
        // Collection modifiée en place : Hibernate ne réécrit que les préférences changées.
        Set<ActivityCategory> preferences = request.preferences() == null ? Set.of() : request.preferences();
        itinerary.getPreferences().retainAll(preferences);
        itinerary.getPreferences().addAll(preferences);
    }

    /** Seul : 1 voyageur ; en couple : 2 ; famille et amis : nombre libre (non déduit). */
    static Integer impliedTravelerCount(TravelerProfile profile) {
        if (profile == null) {
            return null;
        }
        return switch (profile) {
            case SOLO -> 1;
            case COUPLE -> 2;
            case FAMILY, FRIENDS -> null;
        };
    }

    static void checkTravelers(TravelerProfile profile, Integer count) {
        Integer implied = impliedTravelerCount(profile);
        if (implied != null && count != null && !implied.equals(count)) {
            throw new InvalidRequestException(
                    "Le nombre de voyageurs (%d) ne correspond pas au profil choisi".formatted(count));
        }
    }

    /** Un repas ne s'applique qu'à une étape qui vise un restaurant. */
    static void checkMeal(MealType mealType, Target target) {
        if (mealType != null && (target.listing() == null || target.listing().getType() != ListingType.RESTAURANT)) {
            throw new InvalidRequestException("Un repas ne peut être indiqué que pour un restaurant");
        }
    }

    private static void applyItem(ItineraryItem item, Target target, ItineraryItemRequest request) {
        item.setDestination(target.destination());
        item.setListing(target.listing());
        item.setVisitDate(request.visitDate());
        item.setStartTime(request.startTime());
        item.setDurationMinutes(request.durationMinutes());
        item.setMealType(request.mealType());
        item.setNotes(ListingCommonMapper.trimToNull(request.notes()));
    }

    static void checkDates(LocalDate start, LocalDate end) {
        if (start != null && end != null && end.isBefore(start)) {
            throw new InvalidRequestException("La date de fin doit être postérieure ou égale à la date de début");
        }
    }

    static void checkVisitDate(LocalDate visitDate, LocalDate start, LocalDate end) {
        if (visitDate == null) {
            return;
        }
        if ((start != null && visitDate.isBefore(start)) || (end != null && visitDate.isAfter(end))) {
            throw new InvalidRequestException(
                    "La date de visite %s est en dehors des dates de l'itinéraire".formatted(visitDate));
        }
    }

    private static ItinerarySummaryResponse toSummary(Itinerary itinerary) {
        // getId() sur le proxy de la destination ne la charge pas : pas de requête par ligne.
        Long mainDestinationId = itinerary.getMainDestination() == null ? null : itinerary.getMainDestination().getId();
        return new ItinerarySummaryResponse(itinerary.getId(), itinerary.getTitle(), itinerary.getDescription(),
                itinerary.getStartDate(), itinerary.getEndDate(), itinerary.getTravelerProfile(),
                itinerary.getTravelerCount(), itinerary.getBudget(), mainDestinationId,
                itinerary.getCreatedAt(), itinerary.getUpdatedAt());
    }

    /** Étapes rechargées avec leurs cibles en une requête, dans l'ordre des positions. */
    private ItineraryResponse toResponse(Itinerary itinerary) {
        List<ItineraryItem> items = itinerary.getId() == null
                ? List.of()
                : itemRepository.findByItineraryIdOrderByPositionAscIdAsc(itinerary.getId());
        List<ItineraryItemResponse> itemResponses = items.stream()
                .map(item -> new ItineraryItemResponse(item.getId(), item.getPosition(),
                        targetMapper.toSummary(item.getDestination(), item.getListing()),
                        item.getVisitDate(), item.getStartTime(), item.getDurationMinutes(), item.getMealType(),
                        item.getNotes()))
                .toList();
        DestinationSummary mainDestination = itinerary.getMainDestination() == null
                ? null
                : targetMapper.toDestinationSummary(itinerary.getMainDestination());
        List<ActivityCategory> preferences = itinerary.getPreferences().stream().sorted().toList();
        return new ItineraryResponse(itinerary.getId(), itinerary.getTitle(), itinerary.getDescription(),
                itinerary.getStartDate(), itinerary.getEndDate(), itinerary.getTravelerProfile(),
                itinerary.getTravelerCount(), itinerary.getBudget(), mainDestination, preferences, itemResponses,
                itinerary.getCreatedAt(), itinerary.getUpdatedAt());
    }
}
