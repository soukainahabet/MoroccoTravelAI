package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.AiProperties;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.Standing;
import ma.moroccotravel.api.entity.TravelTheme;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Lecture du catalogue pour l'assistant IA, dans une transaction courte en lecture seule. Bean distinct
 * d'{@link AssistantService} pour que le proxy transactionnel s'applique et que la transaction (et sa connexion
 * MySQL) soit terminée avant l'appel réseau au fournisseur IA. Seuls des champs simples des services sont lus
 * ensuite (OSIV désactivé : aucune relation paresseuse ne doit être parcourue hors de cette méthode).
 */
@Service
public class AssistantCatalogLoader {

    private final AiProperties properties;
    private final DestinationRepository destinationRepository;
    private final ListingRepository listingRepository;

    public AssistantCatalogLoader(AiProperties properties, DestinationRepository destinationRepository,
                                  ListingRepository listingRepository) {
        this.properties = properties;
        this.destinationRepository = destinationRepository;
        this.listingRepository = listingRepository;
    }

    /** Plafond technique de lecture des services éligibles (une ligne de plus est lue pour détecter le dépassement). */
    static final int ELIGIBLE_CAP = 1000;

    /**
     * Destination et catalogue de l'assistant (clés : id des services, ordre des ids).
     *
     * @param catalog            services retenus pour la génération (au plus {@code app.ai.max-catalog-items}),
     *                           présentés à l'IA par identifiant croissant
     * @param eligible           tous les services éligibles lus (au plus {@link #ELIGIBLE_CAP}) : base de vérification
     *                           d'un plan modifié ({@code /estimate})
     * @param eligibleCount      nombre exact d'éligibles, null s'il est inconnu (plafond technique atteint)
     * @param eligibleCapReached plus de {@link #ELIGIBLE_CAP} éligibles : seuls les premiers par id sont lus
     */
    public record Context(Destination destination, Map<Long, Listing> catalog, Map<Long, Listing> eligible,
                          Integer eligibleCount, boolean eligibleCapReached) {

        /** Moins de services retenus que d'éligibles : le catalogue transmis à l'IA est limité. */
        public boolean truncated() {
            return catalog.size() < eligible.size();
        }
    }

    /**
     * Destination (404 si inconnue) et ses services ACTIFS éligibles (événements pendant le séjour, filtrés en SQL
     * avant toute limite), puis sélection de {@code app.ai.max-catalog-items} services par
     * {@link AssistantCatalogRanker} : ordre historique par id sans thème ni standing, sinon scores et quotas.
     * Une seule requête pour les services (aucun COUNT) : {@link #ELIGIBLE_CAP} + 1 lignes au plus.
     */
    @Transactional(readOnly = true)
    public Context load(Long destinationId, LocalDate start, LocalDate end, TravelTheme theme, Standing standing) {
        Destination destination = destinationRepository.findById(destinationId)
                .orElseThrow(() -> new ResourceNotFoundException("Destination", destinationId));
        List<Listing> rows = listingRepository.findAssistantEligible(destination.getId(), ListingStatus.ACTIVE,
                ListingType.EVENT, start, end, PageRequest.of(0, ELIGIBLE_CAP + 1));
        boolean capReached = rows.size() > ELIGIBLE_CAP;
        // Même règle de dates en Java, par sûreté : la requête l'applique déjà.
        List<Listing> eligible = (capReached ? rows.subList(0, ELIGIBLE_CAP) : rows).stream()
                .filter(listing -> !(listing instanceof Event event) || overlaps(event, start, end))
                .toList();
        List<Listing> selected = AssistantCatalogRanker.select(eligible, theme, standing, properties.maxCatalogItems());
        return new Context(destination, byId(selected), byId(eligible), capReached ? null : eligible.size(), capReached);
    }

    private static Map<Long, Listing> byId(List<Listing> listings) {
        Map<Long, Listing> map = new LinkedHashMap<>();
        listings.stream().sorted(Comparator.comparing(Listing::getId)).forEach(l -> map.put(l.getId(), l));
        return Collections.unmodifiableMap(map);
    }

    /** L'événement a lieu au moins un jour entre {@code from} et {@code to} (fin absente = début ; sans début : non). */
    static boolean overlaps(Event event, LocalDate from, LocalDate to) {
        LocalDate start = event.getStartDate();
        LocalDate end = event.getEndDate() == null ? start : event.getEndDate();
        return start != null && !start.isAfter(to) && !end.isBefore(from);
    }
}
