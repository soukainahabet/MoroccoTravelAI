package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.PriceRange;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.entity.Standing;
import ma.moroccotravel.api.entity.TravelTheme;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

/**
 * Sélection des services transmis à l'assistant IA (décisions P1.c), sans Spring ni base : fonctions pures et
 * déterministes.
 * <ul>
 *   <li>Sans thème ni standing : ordre historique, les premiers services par identifiant croissant, sans score ni
 *       quota.</li>
 *   <li>Avec un thème ou un standing : score = thème + standing (correspondance forte +3, moyenne +1, riad pour
 *       {@code LUXURY_RIAD} +3), uniquement à partir des catégories, des étoiles et des gammes de prix du catalogue
 *       (jamais du texte libre, jamais du prix). Places réservées d'abord, au plus {@value #ACCOMMODATION_QUOTA}
 *       hébergements, {@value #RESTAURANT_QUOTA} restaurants et {@value #VISIT_QUOTA} activités ou événements
 *       (moins si le catalogue en a moins), puis places restantes par score décroissant et identifiant croissant :
 *       un type peut dépasser son quota et aucun service n'est exclu parce qu'il ne correspond pas au thème.</li>
 * </ul>
 * Le résultat est toujours renvoyé par identifiant croissant (ordre de présentation à l'IA).
 */
public final class AssistantCatalogRanker {

    static final int STRONG = 3;
    static final int MEDIUM = 1;
    static final int ACCOMMODATION_QUOTA = 20;
    static final int RESTAURANT_QUOTA = 30;
    static final int VISIT_QUOTA = 30;

    private static final Comparator<Listing> BY_ID = Comparator.comparing(Listing::getId);

    private AssistantCatalogRanker() {
    }

    /**
     * Au plus {@code limit} services parmi {@code eligible}, par identifiant croissant.
     */
    public static List<Listing> select(List<Listing> eligible, TravelTheme theme, Standing standing, int limit) {
        if (theme == null && standing == null) {
            return eligible.stream().sorted(BY_ID).limit(limit).toList();
        }
        Comparator<Listing> global = Comparator.<Listing>comparingInt(l -> score(l, theme, standing)).reversed()
                .thenComparing(BY_ID);
        Map<Long, Listing> chosen = new LinkedHashMap<>();
        reserve(eligible, l -> l instanceof Accommodation, ACCOMMODATION_QUOTA,
                accommodationOrder(theme, standing), chosen, limit);
        reserve(eligible, l -> l instanceof Restaurant, RESTAURANT_QUOTA, global, chosen, limit);
        reserve(eligible, l -> l instanceof Activity || l instanceof Event, VISIT_QUOTA, global, chosen, limit);
        eligible.stream().sorted(global)
                .filter(l -> !chosen.containsKey(l.getId()))
                .limit(Math.max(0, limit - chosen.size()))
                .forEach(l -> chosen.put(l.getId(), l));
        return chosen.values().stream().sorted(BY_ID).toList();
    }

    private static void reserve(List<Listing> eligible, Predicate<Listing> kind, int quota, Comparator<Listing> order,
                                Map<Long, Listing> chosen, int limit) {
        eligible.stream().filter(kind).sorted(order)
                .filter(l -> !chosen.containsKey(l.getId()))
                .limit(Math.max(0, Math.min(quota, limit - chosen.size())))
                .forEach(l -> chosen.put(l.getId(), l));
    }

    /**
     * Ordre des hébergements : score décroissant ; pour {@code LUXURY_RIAD}, puis étoiles décroissantes (étoiles
     * absentes après les étoiles renseignées, jamais déduites) ; puis identifiant croissant. Le prix n'intervient pas.
     */
    static Comparator<Listing> accommodationOrder(TravelTheme theme, Standing standing) {
        Comparator<Listing> order = Comparator.<Listing>comparingInt(l -> score(l, theme, standing)).reversed();
        if (standing == Standing.LUXURY_RIAD) {
            order = order.thenComparing(l -> l instanceof Accommodation a ? a.getStarRating() : null,
                    Comparator.nullsLast(Comparator.<Integer>reverseOrder()));
        }
        return order.thenComparing(BY_ID);
    }

    /** Score d'un service : thème + standing (0 sans correspondance). */
    public static int score(Listing listing, TravelTheme theme, Standing standing) {
        int standingScore = standing == Standing.LUXURY_RIAD && listing instanceof Accommodation a
                && a.getAccommodationType() == AccommodationType.RIAD ? STRONG : 0;
        return themeScore(listing, theme) + standingScore;
    }

    /** Correspondances thème → catégories validées en P1.c. */
    static int themeScore(Listing listing, TravelTheme theme) {
        if (theme == null) {
            return 0;
        }
        return switch (theme) {
            case COMPLETE_EXPERIENCE -> 0; // diversité assurée par les quotas
            case HISTORY_HERITAGE -> activity(listing, STRONG, ActivityCategory.MONUMENT, ActivityCategory.CULTURAL_SITE,
                    ActivityCategory.MUSEUM)
                    + activity(listing, MEDIUM, ActivityCategory.GUIDED_TOUR)
                    + event(listing, MEDIUM, EventCategory.MOUSSEM, EventCategory.EXHIBITION);
            case CULINARY_SAFARI -> (listing instanceof Restaurant ? STRONG : 0)
                    + event(listing, MEDIUM, EventCategory.FESTIVAL, EventCategory.FAIR);
            case CULTURE_CRAFT -> activity(listing, MEDIUM, ActivityCategory.WORKSHOP, ActivityCategory.CULTURAL_SITE,
                    ActivityCategory.MUSEUM, ActivityCategory.GUIDED_TOUR)
                    + event(listing, MEDIUM, EventCategory.FESTIVAL, EventCategory.MOUSSEM, EventCategory.EXHIBITION,
                    EventCategory.CONCERT, EventCategory.FAIR);
            case NATURE_HIKING -> activity(listing, STRONG, ActivityCategory.NATURE)
                    + activity(listing, MEDIUM, ActivityCategory.ADVENTURE, ActivityCategory.EXCURSION)
                    + event(listing, MEDIUM, EventCategory.SPORT);
            case SAHARA_DESERT -> (listing instanceof Accommodation a
                    && a.getAccommodationType() == AccommodationType.DESERT_CAMP ? STRONG : 0)
                    + activity(listing, MEDIUM, ActivityCategory.ADVENTURE, ActivityCategory.EXCURSION);
            case LUXURY_SPA -> activity(listing, STRONG, ActivityCategory.WELLNESS)
                    + (listing instanceof Accommodation a && a.getStarRating() != null && a.getStarRating() == 5 ? MEDIUM : 0)
                    + (listing instanceof Restaurant r
                    && (r.getPriceRange() == PriceRange.EXPENSIVE || r.getPriceRange() == PriceRange.LUXURY) ? MEDIUM : 0);
        };
    }

    private static int activity(Listing listing, int points, ActivityCategory... categories) {
        return listing instanceof Activity a && List.of(categories).contains(a.getActivityCategory()) ? points : 0;
    }

    private static int event(Listing listing, int points, EventCategory... categories) {
        return listing instanceof Event e && List.of(categories).contains(e.getEventCategory()) ? points : 0;
    }
}
