package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.BudgetBreakdownResponse;
import ma.moroccotravel.api.dto.DestinationSummary;
import ma.moroccotravel.api.dto.ItineraryItemRequest;
import ma.moroccotravel.api.dto.ItineraryItemResponse;
import ma.moroccotravel.api.dto.ItineraryRequest;
import ma.moroccotravel.api.dto.ItineraryResponse;
import ma.moroccotravel.api.dto.ItineraryStopResponse;
import ma.moroccotravel.api.dto.ItinerarySummaryResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.ReorderItemsRequest;
import ma.moroccotravel.api.dto.TripLimits;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Itinerary;
import ma.moroccotravel.api.entity.ItineraryItem;
import ma.moroccotravel.api.entity.ItineraryStop;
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

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/**
 * Itinéraires personnels. Chaque opération vérifie le propriétaire : l'itinéraire d'un autre utilisateur
 * est traité comme introuvable (404), sans révéler son existence.
 * Les étapes sont numérotées 0..n-1 par le service ; un ajout se place en dernier. La suppression en cascade d'une
 * destination (FK V7 et V12) peut laisser des trous, sans changer l'ordre : seules les positions relatives comptent.
 * Durée : 14 jours au plus quand les deux dates sont données, à la création et à chaque changement de dates ;
 * un itinéraire plus long créé avant cette règle reste consultable et modifiable tant que ses dates ne changent pas.
 * Devise : le {@code budget} reçu est exprimé dans la {@code currency} de la requête (absente ou nulle = MAD) et
 * stocké en MAD. Le taux de la devise de l'itinéraire est figé (instantané) à la création, à chaque changement de
 * devise, ou s'il manque ; il n'est jamais actualisé quand seul le budget change. MAD : aucun taux, aucun appel.
 */
@Service
@Transactional(readOnly = true)
public class ItineraryService {

    static final int MAX_ITINERARIES_PER_USER = 50;
    static final int MAX_ITEMS_PER_ITINERARY = 100;
    static final int MAX_DAYS = TripLimits.MAX_DAYS;
    static final int MAX_STOPS = 10;
    /** Plus grand budget stocké : colonne {@code itineraries.budget} decimal(12,2). */
    static final BigDecimal MAX_BUDGET_MAD = new BigDecimal("9999999999.99");
    static final Set<String> SORTABLE_FIELDS = Set.of("id", "title", "startDate", "createdAt", "updatedAt");
    private static final Sort DEFAULT_SORT = Sort.by("createdAt").descending();
    private static final String RESOURCE = "Itinéraire";
    private static final String ITEM_RESOURCE = "Étape";

    private final ItineraryRepository itineraryRepository;
    private final ItineraryItemRepository itemRepository;
    private final UserRepository userRepository;
    private final TargetResolver targetResolver;
    private final TargetMapper targetMapper;

    /**
     * Aucun accès au fournisseur de taux (E-3) : les écritures reçoivent le taux déjà obtenu, hors transaction, par
     * {@link ItineraryCommandService} ; un taux manquant lève {@link RateRequiredException} avant toute écriture.
     */
    public ItineraryService(ItineraryRepository itineraryRepository, ItineraryItemRepository itemRepository,
                            UserRepository userRepository, TargetResolver targetResolver, TargetMapper targetMapper) {
        this.itineraryRepository = itineraryRepository;
        this.itemRepository = itemRepository;
        this.userRepository = userRepository;
        this.targetResolver = targetResolver;
        this.targetMapper = targetMapper;
    }

    /**
     * Crée un itinéraire. {@code rate} : taux du jour de la devise demandée, obtenu hors transaction ({@code null} au
     * premier essai) ; s'il en faut un et qu'il manque, {@link RateRequiredException} (rien n'est écrit).
     */
    @Transactional
    public ItineraryResponse create(Long userId, ItineraryRequest request, ExchangeRateService.Snapshot rate) {
        checkDates(request.startDate(), request.endDate());
        checkDuration(request.startDate(), request.endDate());
        checkTravelers(request.travelerProfile(), request.travelerCount());
        if (itineraryRepository.countByUserId(userId) >= MAX_ITINERARIES_PER_USER) {
            throw new OperationNotAllowedException(
                    "Nombre maximal d'itinéraires atteint (%d)".formatted(MAX_ITINERARIES_PER_USER));
        }
        Destination mainDestination = mainDestination(request);
        List<Destination> stops = stops(request.stopDestinationIds(), mainDestination);
        Itinerary itinerary = new Itinerary();
        itinerary.setUser(userRepository.getReferenceById(userId));
        apply(itinerary, request, mainDestination, rate);
        if (stops != null) {
            replaceStops(itinerary, stops);
        }
        return toResponse(itineraryRepository.saveAndFlush(itinerary));
    }

    /**
     * Enregistrement d'un plan de l'assistant IA : l'itinéraire et toutes ses étapes dans une seule transaction (une
     * étape refusée annule tout), avec le taux obtenu hors transaction comme pour {@link #create}.
     */
    @Transactional
    public ItineraryResponse createWithItems(Long userId, ItineraryRequest request, List<ItineraryItemRequest> items,
                                             ExchangeRateService.Snapshot rate) {
        ItineraryResponse created = create(userId, request, rate);
        if (items.isEmpty()) {
            return created;
        }
        return addItems(userId, created.id(), items);
    }

    public PageResponse<ItinerarySummaryResponse> findMine(Long userId, Pageable pageable) {
        Pageable validated = PageableSupport.withValidatedSort(pageable, SORTABLE_FIELDS, DEFAULT_SORT);
        return PageResponse.from(itineraryRepository.findByUserId(userId, validated), ItineraryService::toSummary);
    }

    public ItineraryResponse findMine(Long userId, Long id) {
        return toResponse(getOwned(userId, id));
    }

    /**
     * Les nouvelles dates doivent encore contenir les dates de visite des étapes existantes. La limite de durée
     * ne s'applique que si les dates changent. {@code rate} : comme pour {@link #create} ; il n'en faut un que si la
     * devise change ou si aucun taux utilisable n'est figé (un changement de budget seul n'en demande aucun).
     */
    @Transactional
    public ItineraryResponse update(Long userId, Long id, ItineraryRequest request, ExchangeRateService.Snapshot rate) {
        checkDates(request.startDate(), request.endDate());
        checkTravelers(request.travelerProfile(), request.travelerCount());
        Itinerary itinerary = getOwned(userId, id);
        if (!Objects.equals(itinerary.getStartDate(), request.startDate())
                || !Objects.equals(itinerary.getEndDate(), request.endDate())) {
            checkDuration(request.startDate(), request.endDate());
        }
        for (ItineraryItem item : itinerary.getItems()) {
            checkVisitDate(item.getVisitDate(), request.startDate(), request.endDate());
        }
        Destination mainDestination = mainDestination(request);
        List<Destination> stops;
        if (request.stopDestinationIds() == null) {
            // Étapes conservées : elles ne doivent pas reprendre la nouvelle destination principale.
            stops = null;
            checkStopsExclude(itinerary.getStops().stream().map(ItineraryStop::getDestination).toList(),
                    mainDestination);
        } else {
            stops = stops(request.stopDestinationIds(), mainDestination);
        }
        apply(itinerary, request, mainDestination, rate);
        if (stops != null) {
            replaceStops(itinerary, stops);
        }
        return toResponse(itineraryRepository.saveAndFlush(itinerary));
    }

    @Transactional
    public void delete(Long userId, Long id) {
        itineraryRepository.delete(getOwned(userId, id));
    }

    // ---------- Étapes ----------

    @Transactional
    public ItineraryResponse addItem(Long userId, Long id, ItineraryItemRequest request) {
        return addItems(userId, id, List.of(request));
    }

    /**
     * Ajoute des étapes à la suite, dans l'ordre donné : mêmes règles que {@link #addItem} pour chacune (cible,
     * date, repas, plafond d'étapes), une seule écriture et un seul calcul du budget. Une étape refusée annule tout.
     */
    @Transactional
    public ItineraryResponse addItems(Long userId, Long id, List<ItineraryItemRequest> requests) {
        Itinerary itinerary = getOwned(userId, id);
        if (itinerary.getItems().size() + requests.size() > MAX_ITEMS_PER_ITINERARY) {
            throw new OperationNotAllowedException(
                    "Nombre maximal d'étapes atteint (%d)".formatted(MAX_ITEMS_PER_ITINERARY));
        }
        for (ItineraryItemRequest request : requests) {
            Target target = targetResolver.resolve(request);
            checkVisitDate(request.visitDate(), itinerary.getStartDate(), itinerary.getEndDate());
            checkMeal(request.mealType(), target);
            ItineraryItem item = new ItineraryItem();
            item.setItinerary(itinerary);
            item.setPosition(itinerary.getItems().size());
            applyItem(item, target, request);
            itinerary.getItems().add(item);
        }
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

    /**
     * Étapes facultatives demandées, dans l'ordre : {@code null} si la liste est absente. 10 au plus, sans doublon,
     * différentes de la destination principale ; chaque destination doit exister (404 sinon).
     */
    private List<Destination> stops(List<Long> destinationIds, Destination mainDestination) {
        if (destinationIds == null) {
            return null;
        }
        if (destinationIds.size() > MAX_STOPS) {
            throw new InvalidRequestException(
                    "Un itinéraire compte au plus %d étapes facultatives".formatted(MAX_STOPS));
        }
        if (destinationIds.stream().anyMatch(Objects::isNull)) {
            throw new InvalidRequestException("Une étape facultative doit indiquer une destination");
        }
        if (new HashSet<>(destinationIds).size() != destinationIds.size()) {
            throw new InvalidRequestException("Une destination ne peut figurer qu'une fois parmi les étapes facultatives");
        }
        List<Destination> stops = destinationIds.stream().map(targetResolver::destination).toList();
        checkStopsExclude(stops, mainDestination);
        return stops;
    }

    static void checkStopsExclude(List<Destination> stops, Destination mainDestination) {
        if (mainDestination != null && stops.stream().anyMatch(d -> d.getId().equals(mainDestination.getId()))) {
            throw new InvalidRequestException(
                    "La destination principale ne peut pas être aussi une étape facultative");
        }
    }

    /**
     * Remplace les étapes facultatives (positions 0..n-1 dans l'ordre donné). Position UNIQUE en base : les
     * anciennes lignes sont supprimées (flush) avant l'insertion des nouvelles, Hibernate insérant sinon avant de
     * supprimer. Rien n'est réécrit si la liste est identique.
     */
    private void replaceStops(Itinerary itinerary, List<Destination> destinations) {
        List<Long> current = itinerary.getStops().stream().map(stop -> stop.getDestination().getId()).toList();
        List<Long> requested = destinations.stream().map(Destination::getId).toList();
        if (current.equals(requested)) {
            return;
        }
        if (!itinerary.getStops().isEmpty()) {
            itinerary.getStops().clear();
            itineraryRepository.flush();
        }
        for (int position = 0; position < destinations.size(); position++) {
            ItineraryStop stop = new ItineraryStop();
            stop.setItinerary(itinerary);
            stop.setDestination(destinations.get(position));
            stop.setPosition(position);
            itinerary.getStops().add(stop);
        }
    }

    /** Champ à trois états : absent ({@code null}) = valeur actuelle ; vide = effacé ; sinon la valeur donnée. */
    static <T> T merged(Optional<T> requested, T current) {
        return requested == null ? current : requested.orElse(null);
    }

    /** 1 à {@value #MAX_DAYS} jours, début et fin inclus, quand les deux dates sont données. */
    static void checkDuration(LocalDate start, LocalDate end) {
        if (start != null && end != null && ChronoUnit.DAYS.between(start, end) + 1 > MAX_DAYS) {
            throw new InvalidRequestException(
                    "La durée d'un itinéraire ne peut pas dépasser %d jours".formatted(MAX_DAYS));
        }
    }

    private void apply(Itinerary itinerary, ItineraryRequest request, Destination mainDestination,
                       ExchangeRateService.Snapshot rate) {
        // En premier : un taux manquant interrompt l'essai avant toute modification de l'itinéraire.
        applyCurrency(itinerary, merged(request.currency(), itinerary.getCurrency()), rate);
        itinerary.setTitle(request.title().trim());
        itinerary.setDescription(ListingCommonMapper.trimToNull(request.description()));
        itinerary.setStartDate(request.startDate());
        itinerary.setEndDate(request.endDate());
        itinerary.setTravelerProfile(request.travelerProfile());
        itinerary.setTravelerCount(request.travelerCount() != null
                ? request.travelerCount()
                : impliedTravelerCount(request.travelerProfile()));
        itinerary.setBudget(budgetInMad(request, itinerary));
        itinerary.setStanding(merged(request.standing(), itinerary.getStanding()));
        itinerary.setTheme(merged(request.theme(), itinerary.getTheme()));
        itinerary.setMainDestination(mainDestination);
        // Collection modifiée en place : Hibernate ne réécrit que les préférences changées.
        Set<ActivityCategory> preferences = request.preferences() == null ? Set.of() : request.preferences();
        itinerary.getPreferences().retainAll(preferences);
        itinerary.getPreferences().addAll(preferences);
    }

    /**
     * Devise de l'itinéraire et instantané de son taux : MAD (ou aucune) efface le taux ; une autre devise prend le
     * taux du jour si elle change ou si aucun taux utilisable n'est figé, sinon le taux figé est conservé. Le taux du
     * jour est celui reçu ({@code rate}) : jamais d'appel au fournisseur ici (transaction ouverte).
     *
     * @throws RateRequiredException taux du jour nécessaire mais non fourni (ou d'une autre devise)
     */
    private static void applyCurrency(Itinerary itinerary, CurrencyCode currency, ExchangeRateService.Snapshot rate) {
        if (currency == null || currency == CurrencyCode.MAD) {
            itinerary.setCurrency(currency);
            itinerary.setExchangeRate(null);
            itinerary.setExchangeRateDate(null);
            itinerary.setExchangeRateSource(null);
            return;
        }
        if (currency != itinerary.getCurrency() || !MoneyConverter.isUsableRate(itinerary.getExchangeRate())) {
            if (rate == null || rate.currency() != currency) {
                throw new RateRequiredException(currency);
            }
            itinerary.setExchangeRate(rate.rate());
            itinerary.setExchangeRateDate(rate.date());
            itinerary.setExchangeRateSource(rate.source());
        }
        itinerary.setCurrency(currency);
    }

    /**
     * Budget reçu → MAD : exprimé dans la devise de la requête (absente ou nulle = MAD), converti avec le taux figé
     * de l'itinéraire. Le résultat doit tenir dans la colonne {@code budget} (decimal(12,2)).
     */
    static BigDecimal budgetInMad(ItineraryRequest request, Itinerary itinerary) {
        if (request.budget() == null) {
            return null;
        }
        CurrencyCode typed = request.currency() == null ? null : request.currency().orElse(null);
        MoneyConverter money = typed == null || typed == CurrencyCode.MAD
                ? MoneyConverter.MAD
                : new MoneyConverter(typed, itinerary.getExchangeRate());
        return budgetToMad(request.budget(), money);
    }

    /**
     * Budget saisi dans la devise de {@code money} → MAD (au centime, HALF_UP ; montant inchangé en MAD), plafonné à
     * {@link #MAX_BUDGET_MAD} après conversion. Seule règle, partagée par les itinéraires et l'assistant IA.
     *
     * @throws InvalidRequestException budget trop élevé une fois converti (400)
     */
    static BigDecimal budgetToMad(BigDecimal budget, MoneyConverter money) {
        BigDecimal mad = money.isMad() ? budget : money.toMad(budget);
        if (mad.compareTo(MAX_BUDGET_MAD) > 0) {
            throw new InvalidRequestException("Le budget est trop élevé une fois converti en dirhams");
        }
        return mad;
    }

    /** Devise des montants d'une réponse : celle de l'itinéraire si son taux est figé, sinon MAD. */
    static MoneyConverter displayCurrency(Itinerary itinerary) {
        CurrencyCode currency = itinerary.getCurrency();
        if (currency == null || currency == CurrencyCode.MAD || !MoneyConverter.isUsableRate(itinerary.getExchangeRate())) {
            return MoneyConverter.MAD;
        }
        return new MoneyConverter(currency, itinerary.getExchangeRate());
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
                itinerary.getTravelerCount(), itinerary.getBudget(), mainDestinationId, itinerary.getCurrency(),
                itinerary.getStanding(), itinerary.getTheme(), itinerary.getCreatedAt(), itinerary.getUpdatedAt());
    }

    /** Étapes rechargées avec leurs cibles en une requête, dans l'ordre des positions. */
    private ItineraryResponse toResponse(Itinerary itinerary) {
        List<ItineraryItem> items = itinerary.getId() == null
                ? List.of()
                : itemRepository.findByItineraryIdOrderByPositionAscIdAsc(itinerary.getId());
        MoneyConverter money = displayCurrency(itinerary);
        BudgetCalculator.Result budget = BudgetCalculator.compute(itinerary.getBudget(), itinerary.getStartDate(),
                itinerary.getEndDate(), itinerary.getTravelerCount(), items, money);
        BudgetBreakdownResponse breakdown = budget.breakdown();
        if (money.isMad() && itinerary.getCurrency() != null && itinerary.getCurrency() != CurrencyCode.MAD) {
            breakdown = breakdown.withWarningFirst(("Taux de change %s non fixé : montants affichés en MAD. "
                    + "Enregistrez de nouveau l'itinéraire en %s pour fixer le taux.")
                    .formatted(itinerary.getCurrency(), itinerary.getCurrency()));
        }
        List<ItineraryItemResponse> itemResponses = items.stream()
                .map(item -> {
                    BudgetCalculator.ItemCost cost = budget.items().getOrDefault(item.getId(),
                            BudgetCalculator.ItemCost.NONE);
                    return new ItineraryItemResponse(item.getId(), item.getPosition(),
                            targetMapper.toSummary(item.getDestination(), item.getListing()),
                            item.getVisitDate(), item.getStartTime(), item.getDurationMinutes(), item.getMealType(),
                            item.getNotes(), cost.category(), cost.estimatedCost(), cost.unitPrice(),
                            cost.nightsCounted(), cost.priceUnknown());
                })
                .toList();
        DestinationSummary mainDestination = itinerary.getMainDestination() == null
                ? null
                : targetMapper.toDestinationSummary(itinerary.getMainDestination());
        List<ActivityCategory> preferences = itinerary.getPreferences().stream().sorted().toList();
        List<DestinationSummary> stopDestinations = itinerary.getStops().stream()
                .sorted((a, b) -> Integer.compare(a.getPosition(), b.getPosition()))
                .map(stop -> targetMapper.toDestinationSummary(stop.getDestination()))
                .toList();
        // Rang dans l'ordre de visite (0..n-1) : les positions stockées peuvent avoir des trous après la suppression
        // d'une destination (FK V12 en CASCADE). Lecture seule : aucune entité n'est modifiée.
        List<ItineraryStopResponse> stops = IntStream.range(0, stopDestinations.size())
                .mapToObj(rank -> new ItineraryStopResponse(rank, stopDestinations.get(rank)))
                .toList();
        return new ItineraryResponse(itinerary.getId(), itinerary.getTitle(), itinerary.getDescription(),
                itinerary.getStartDate(), itinerary.getEndDate(), itinerary.getTravelerProfile(),
                itinerary.getTravelerCount(), itinerary.getBudget(), breakdown.budget(), money.currency(),
                mainDestination, preferences,
                itinerary.getCurrency(), itinerary.getStanding(), itinerary.getTheme(), itinerary.getExchangeRate(),
                itinerary.getExchangeRateDate(), itinerary.getExchangeRateSource(), stops, itemResponses,
                breakdown, itinerary.getCreatedAt(), itinerary.getUpdatedAt());
    }
}
