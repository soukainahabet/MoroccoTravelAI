package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.MealType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;

/**
 * Étape d'un itinéraire. Coût calculé par le serveur ({@code BudgetCalculator}) : {@code costCategory} (nul pour une
 * destination), {@code estimatedCost} pour le groupe (nul si le prix n'est pas publié ou pour une destination),
 * {@code nightsCounted} (hébergement uniquement : nuits qui lui sont attribuées), {@code priceUnknown}.
 * Montants dans la devise du budget ({@code budgetBreakdown.currency}) ; {@code unitPrice} : prix publié converti
 * (par nuit ou par personne), nul s'il n'est pas publié ; {@code estimatedCost} = {@code unitPrice} × quantité.
 */
public record ItineraryItemResponse(
        Long id,
        int position,
        TargetSummary target,
        LocalDate visitDate,
        LocalTime startTime,
        Integer durationMinutes,
        MealType mealType,
        String notes,
        BudgetCategory costCategory,
        BigDecimal estimatedCost,
        BigDecimal unitPrice,
        Integer nightsCounted,
        boolean priceUnknown
) {
}
