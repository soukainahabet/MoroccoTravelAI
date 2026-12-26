package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.AssistantPlanRequest;
import ma.moroccotravel.api.dto.AssistantPlanResponse.Advisory;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.Restaurant;
import ma.moroccotravel.api.entity.Standing;
import ma.moroccotravel.api.entity.TravelTheme;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Informations non bloquantes de l'assistant (P1.c.3), sans Spring ni base : fonctions pures et déterministes,
 * calculées par le serveur à partir du catalogue chargé ({@link AssistantCatalogLoader.Context}) et des paramètres de
 * la demande. Elles ne s'appuient que sur les catégories, les types, les étoiles et les gammes de prix (jamais sur les
 * descriptions libres ni sur les prix) et ne vérifient pas le contenu du plan généré.
 * <p>
 * Ordre : catalogue (un seul code), préférences (un avis groupé), thème, standing. Plafond technique atteint : aucun
 * avis de préférence, de thème ni de standing (l'absence parmi les premiers services lus ne prouve rien).
 */
public final class AssistantAdvisories {

    public static final String CATALOG_TRUNCATED = "CATALOG_TRUNCATED";
    public static final String CATALOG_CAP_REACHED = "CATALOG_CAP_REACHED";
    public static final String PREFERENCE_UNAVAILABLE = "PREFERENCE_UNAVAILABLE";
    public static final String PREFERENCE_UNVERIFIABLE = "PREFERENCE_UNVERIFIABLE";

    private AssistantAdvisories() {
    }

    /** Informations à joindre à un plan (liste vide si rien à signaler). */
    public static List<Advisory> of(AssistantCatalogLoader.Context context, AssistantPlanRequest request) {
        List<Advisory> advisories = new ArrayList<>();
        int selected = context.catalog().size();
        if (context.eligibleCapReached()) {
            advisories.add(new Advisory(CATALOG_CAP_REACHED, ("L'assistant a sélectionné parmi %d services ; plus de "
                    + "%s services sont disponibles pour votre séjour.").formatted(selected, "1 000")));
            return List.copyOf(advisories);
        }
        if (context.truncated() && context.eligibleCount() != null) {
            advisories.add(new Advisory(CATALOG_TRUNCATED,
                    "L'assistant a sélectionné parmi %d des %d services disponibles pour votre séjour."
                            .formatted(selected, context.eligibleCount())));
        }
        Collection<Listing> eligible = context.eligible().values();
        preferences(eligible, request.preferences(), advisories);
        theme(eligible, request.theme(), advisories);
        if (request.standing() == Standing.LUXURY_RIAD && eligible.stream().noneMatch(AssistantAdvisories::isRiad)) {
            advisories.add(new Advisory(PREFERENCE_UNAVAILABLE, "Aucun riad n'est disponible pour votre séjour à cette "
                    + "destination ; d'autres hébergements peuvent être proposés."));
        }
        return List.copyOf(advisories);
    }

    /** Catégories demandées sans aucune activité éligible : un seul avis, dans l'ordre de l'énumération. */
    private static void preferences(Collection<Listing> eligible, Set<ActivityCategory> preferences,
                                    List<Advisory> advisories) {
        if (preferences == null || preferences.isEmpty()) {
            return;
        }
        String missing = Arrays.stream(ActivityCategory.values())
                .filter(preferences::contains)
                .filter(category -> eligible.stream()
                        .noneMatch(l -> l instanceof Activity a && a.getActivityCategory() == category))
                .map(AssistantAdvisories::label)
                .collect(Collectors.joining(", "));
        if (!missing.isEmpty()) {
            advisories.add(new Advisory(PREFERENCE_UNAVAILABLE,
                    "Aucune activité " + missing + " n'est disponible pour votre séjour à cette destination."));
        }
    }

    /**
     * Thème sans aucun service correspondant (règles de {@link AssistantCatalogRanker}). Luxe et spa sans
     * correspondance alors que des étoiles ou des gammes de prix manquent : invérifiable plutôt qu'indisponible.
     */
    private static void theme(Collection<Listing> eligible, TravelTheme theme, List<Advisory> advisories) {
        if (theme == null || theme == TravelTheme.COMPLETE_EXPERIENCE
                || eligible.stream().anyMatch(l -> AssistantCatalogRanker.themeScore(l, theme) > 0)) {
            return;
        }
        if (theme == TravelTheme.LUXURY_SPA && eligible.stream().anyMatch(AssistantAdvisories::luxuryUnknown)) {
            advisories.add(new Advisory(PREFERENCE_UNVERIFIABLE, "Certaines informations nécessaires pour vérifier "
                    + "le niveau de luxe ne sont pas renseignées dans le catalogue."));
            return;
        }
        advisories.add(new Advisory(PREFERENCE_UNAVAILABLE, "Aucun service du catalogue ne correspond au thème « "
                + label(theme) + " » pour votre séjour à cette destination."));
    }

    private static boolean isRiad(Listing listing) {
        return listing instanceof Accommodation a && a.getAccommodationType() == AccommodationType.RIAD;
    }

    /** Hébergement sans étoiles ou restaurant sans gamme de prix : niveau de luxe non renseigné. */
    private static boolean luxuryUnknown(Listing listing) {
        return listing instanceof Accommodation a && a.getStarRating() == null
                || listing instanceof Restaurant r && r.getPriceRange() == null;
    }

    /** Libellés français, identiques à ceux de l'application Angular ({@code ACTIVITY_CATEGORY_LABELS}). */
    static String label(ActivityCategory category) {
        return switch (category) {
            case EXCURSION -> "Excursion";
            case GUIDED_TOUR -> "Visite guidée";
            case ADVENTURE -> "Aventure";
            case CULTURAL_SITE -> "Site culturel";
            case MONUMENT -> "Monument";
            case MUSEUM -> "Musée";
            case NATURE -> "Nature";
            case WELLNESS -> "Bien-être";
            case WORKSHOP -> "Atelier";
            case OTHER -> "Autre";
        };
    }

    static String label(TravelTheme theme) {
        return switch (theme) {
            case COMPLETE_EXPERIENCE -> "Expérience complète";
            case HISTORY_HERITAGE -> "Histoire et patrimoine";
            case CULINARY_SAFARI -> "Safari culinaire";
            case CULTURE_CRAFT -> "Culture et artisanat";
            case NATURE_HIKING -> "Nature et randonnée";
            case SAHARA_DESERT -> "Sahara et désert";
            case LUXURY_SPA -> "Luxe et spa";
        };
    }
}
