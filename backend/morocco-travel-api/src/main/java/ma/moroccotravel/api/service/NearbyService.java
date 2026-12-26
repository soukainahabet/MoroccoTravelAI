package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.NearbyPlaceResponse;
import ma.moroccotravel.api.dto.NearbyPlaceType;
import ma.moroccotravel.api.dto.NearbyResponse;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.geo.GeoPoint;
import ma.moroccotravel.api.geo.GeoPositions;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.repository.EventRepository;
import ma.moroccotravel.api.repository.ListingRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;

/**
 * Lieux réels du catalogue autour d'une position au Maroc : destinations et services ACTIFS géolocalisés,
 * événements non terminés (date du Maroc). Recherche en deux temps : rectangle englobant le rayon en SQL
 * (nombre de candidats plafonné), puis distance exacte (Haversine) calculée ici, filtre au rayon et tri.
 * La position reçue est arrondie à 0,001° ; elle n'est ni stockée ni journalisée.
 */
@Service
@Transactional(readOnly = true)
public class NearbyService {

    static final int POSITION_DECIMALS = 3;
    static final int MIN_RADIUS_KM = 1;
    static final int MAX_RADIUS_KM = 50;
    static final int DEFAULT_RADIUS_KM = 10;
    static final int MAX_LIMIT = 50;
    static final int DEFAULT_LIMIT = 20;
    /** Candidats lus au plus par source (destinations, services, événements) : borne le coût d'une recherche. */
    static final int MAX_CANDIDATES = 500;
    /** Rayon terrestre moyen (UGGI), en mètres. */
    static final double EARTH_RADIUS_METERS = 6_371_008.8;
    static final ZoneId MOROCCO = ZoneId.of("Africa/Casablanca");

    private static final Set<ListingType> NON_EVENT_TYPES =
            EnumSet.of(ListingType.ACCOMMODATION, ListingType.RESTAURANT, ListingType.ACTIVITY);

    private final DestinationRepository destinationRepository;
    private final ListingRepository listingRepository;
    private final EventRepository eventRepository;
    private final Clock clock;

    public NearbyService(DestinationRepository destinationRepository, ListingRepository listingRepository,
                         EventRepository eventRepository, Clock clock) {
        this.destinationRepository = destinationRepository;
        this.listingRepository = listingRepository;
        this.eventRepository = eventRepository;
        this.clock = clock;
    }

    /**
     * @param radiusKm 1 à 50 (défaut 10)
     * @param limit    1 à 50 (défaut 20)
     * @param types    types demandés ; null ou vide → tous
     */
    public NearbyResponse search(Double latitude, Double longitude, Integer radiusKm, Integer limit,
                                 Collection<NearbyPlaceType> types) {
        GeoPoint origin = GeoPositions.inMorocco(latitude, longitude, POSITION_DECIMALS,
                "Exploration à proximité disponible uniquement pour une position au Maroc");
        int radius = bounded(radiusKm, DEFAULT_RADIUS_KM, MIN_RADIUS_KM, MAX_RADIUS_KM,
                "Le rayon doit être compris entre %d et %d km".formatted(MIN_RADIUS_KM, MAX_RADIUS_KM));
        int max = bounded(limit, DEFAULT_LIMIT, 1, MAX_LIMIT,
                "Le nombre de résultats doit être compris entre 1 et %d".formatted(MAX_LIMIT));
        Set<NearbyPlaceType> wanted = types == null || types.isEmpty()
                ? EnumSet.allOf(NearbyPlaceType.class) : EnumSet.copyOf(types);

        Box box = Box.around(origin, radius);
        Pageable candidates = PageRequest.of(0, MAX_CANDIDATES);
        boolean capped = false;
        List<NearbyPlaceResponse> found = new ArrayList<>();

        if (wanted.contains(NearbyPlaceType.DESTINATION)) {
            List<Destination> destinations = destinationRepository.findInBox(
                    box.minLatitude, box.maxLatitude, box.minLongitude, box.maxLongitude, candidates);
            capped |= destinations.size() >= MAX_CANDIDATES;
            destinations.forEach(d -> found.add(place(origin, d)));
        }
        Set<ListingType> listingTypes = EnumSet.noneOf(ListingType.class);
        for (ListingType type : NON_EVENT_TYPES) {
            if (wanted.contains(NearbyPlaceType.valueOf(type.name()))) {
                listingTypes.add(type);
            }
        }
        if (!listingTypes.isEmpty()) {
            List<Listing> listings = listingRepository.findInBox(ListingStatus.ACTIVE, listingTypes,
                    box.minLatitude, box.maxLatitude, box.minLongitude, box.maxLongitude, candidates);
            capped |= listings.size() >= MAX_CANDIDATES;
            listings.forEach(l -> found.add(place(origin, l)));
        }
        if (wanted.contains(NearbyPlaceType.EVENT)) {
            LocalDate today = LocalDate.now(clock.withZone(MOROCCO));
            List<Event> events = eventRepository.findUpcomingInBox(ListingStatus.ACTIVE, today,
                    box.minLatitude, box.maxLatitude, box.minLongitude, box.maxLongitude, candidates);
            capped |= events.size() >= MAX_CANDIDATES;
            events.forEach(e -> found.add(place(origin, e)));
        }

        long radiusMeters = radius * 1000L;
        List<NearbyPlaceResponse> inRadius = found.stream()
                .filter(p -> p.distanceMeters() <= radiusMeters)
                .sorted(Comparator.comparingLong(NearbyPlaceResponse::distanceMeters)
                        .thenComparing(NearbyPlaceResponse::name, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(NearbyPlaceResponse::type)
                        .thenComparing(NearbyPlaceResponse::id))
                .toList();
        boolean truncated = capped || inRadius.size() > max;
        return new NearbyResponse(origin.latitude(), origin.longitude(), radius, max, truncated,
                inRadius.subList(0, Math.min(max, inRadius.size())));
    }

    /** Distance du grand cercle (formule de Haversine), en mètres. */
    static double distanceMeters(double latitude1, double longitude1, double latitude2, double longitude2) {
        double phi1 = Math.toRadians(latitude1);
        double phi2 = Math.toRadians(latitude2);
        double deltaPhi = Math.toRadians(latitude2 - latitude1);
        double deltaLambda = Math.toRadians(longitude2 - longitude1);
        double h = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2)
                + Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
        return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1.0, Math.sqrt(h)));
    }

    private static int bounded(Integer value, int defaultValue, int min, int max, String message) {
        if (value == null) {
            return defaultValue;
        }
        if (value < min || value > max) {
            throw new InvalidRequestException(message);
        }
        return value;
    }

    private static long roundedDistance(GeoPoint origin, double latitude, double longitude) {
        return Math.round(distanceMeters(origin.latitude(), origin.longitude(), latitude, longitude));
    }

    private static NearbyPlaceResponse place(GeoPoint origin, Destination d) {
        return new NearbyPlaceResponse(NearbyPlaceType.DESTINATION, d.getId(), d.getName(),
                d.getCategory() == null ? null : d.getCategory().name(), null, d.getCity(), d.getRegion(),
                d.getLatitude(), d.getLongitude(), roundedDistance(origin, d.getLatitude(), d.getLongitude()),
                d.getImageUrl(), null, null, null);
    }

    private static NearbyPlaceResponse place(GeoPoint origin, Listing l) {
        String category = null;
        String cuisine = null;
        LocalDate startDate = null;
        LocalDate endDate = null;
        BigDecimal price = null;
        switch (l) {
            case Accommodation a -> {
                category = name(a.getAccommodationType());
                price = a.getPricePerNight();
            }
            case Activity a -> {
                category = name(a.getActivityCategory());
                price = a.getPrice();
            }
            case Restaurant r -> {
                cuisine = r.getCuisine();
                price = r.getAveragePrice();
            }
            case Event e -> {
                category = name(e.getEventCategory());
                startDate = e.getStartDate();
                endDate = e.getEndDate();
                price = e.getPrice();
            }
            default -> {
            }
        }
        Destination destination = l.getDestination();
        return new NearbyPlaceResponse(NearbyPlaceType.valueOf(l.getType().name()), l.getId(), l.getName(), category,
                cuisine, destination.getCity(), destination.getRegion(), l.getLatitude(), l.getLongitude(),
                roundedDistance(origin, l.getLatitude(), l.getLongitude()), l.getImageUrl(), startDate, endDate,
                price);
    }

    private static String name(Enum<?> value) {
        return value == null ? null : value.name();
    }

    /** Rectangle englobant un cercle de rayon donné (sphère ; le Maroc est loin des pôles et de l'antiméridien). */
    record Box(double minLatitude, double maxLatitude, double minLongitude, double maxLongitude) {
        static Box around(GeoPoint center, int radiusKm) {
            double deltaLatitude = Math.toDegrees(radiusKm * 1000.0 / EARTH_RADIUS_METERS);
            double deltaLongitude = Math.toDegrees(radiusKm * 1000.0
                    / (EARTH_RADIUS_METERS * Math.cos(Math.toRadians(center.latitude()))));
            return new Box(center.latitude() - deltaLatitude, center.latitude() + deltaLatitude,
                    center.longitude() - deltaLongitude, center.longitude() + deltaLongitude);
        }
    }
}
