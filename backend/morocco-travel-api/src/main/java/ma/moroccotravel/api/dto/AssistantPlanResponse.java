package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.MealType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

/**
 * Plan proposé par l'assistant IA, vérifié par le serveur : chaque étape est un service ACTIF du catalogue réel,
 * les dates sont recalculées et les coûts estimés à partir des prix du catalogue (jamais des prix de l'IA).
 * Aucune réservation n'est faite ni garantie.
 *
 * @param status       PLAN (plan proposé) ou NEEDS_INFO (questions à poser au voyageur)
 * @param estimatedTotal somme des coûts connus ; {@code costComplete} faux si un prix manque au catalogue
 * @param withinBudget null si aucun budget n'est fourni
 * @param warnings     étapes écartées ou ajustées par le serveur, limites de l'estimation
 */
public record AssistantPlanResponse(
        String status,
        List<String> questions,
        String summary,
        String rationale,
        DestinationSummary destination,
        LocalDate startDate,
        LocalDate endDate,
        int travelerCount,
        BigDecimal budget,
        BigDecimal estimatedTotal,
        boolean costComplete,
        Boolean withinBudget,
        List<Day> days,
        List<String> warnings,
        String provider,
        String model
) {

    public record Day(int dayNumber, LocalDate date, String title, BigDecimal estimatedCost, List<Step> steps) {
    }

    /**
     * @param unitPrice     prix catalogue (par nuit, par personne ou prix moyen selon {@code priceUnit})
     * @param estimatedCost coût estimé de l'étape pour le groupe ; null si le prix n'est pas communiqué
     */
    public record Step(Long listingId, ListingType type, String name, String imageUrl, LocalTime startTime,
                       Integer durationMinutes, MealType mealType, String note, BigDecimal unitPrice,
                       String priceUnit, BigDecimal estimatedCost) {
    }
}
