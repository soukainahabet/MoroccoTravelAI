package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.Standing;
import ma.moroccotravel.api.entity.TravelTheme;
import ma.moroccotravel.api.entity.TravelerProfile;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * Itinéraire détaillé : champs du planificateur, étapes facultatives (destinations secondaires) et étapes du
 * programme, dans l'ordre. {@code currency} NULL = MAD.
 * <ul>
 *   <li>{@code budget} : toujours en MAD (valeur stockée, inchangée pour les clients existants) ;</li>
 *   <li>{@code budgetAmount} : le même budget dans {@code budgetCurrency}, la devise de tous les montants de
 *       {@code budgetBreakdown} et des étapes : la devise de l'itinéraire quand son taux est figé, sinon MAD ;</li>
 *   <li>{@code exchangeRate} (1 MAD = taux × devise), {@code exchangeRateDate}, {@code exchangeRateSource} :
 *       instantané du taux, figé à la création et à chaque changement de devise.</li>
 * </ul>
 * {@code budgetBreakdown} : budget calculé par le serveur ({@code BudgetCalculator}), recalculé à chaque réponse.
 */
public record ItineraryResponse(
        Long id,
        String title,
        String description,
        LocalDate startDate,
        LocalDate endDate,
        TravelerProfile travelerProfile,
        Integer travelerCount,
        BigDecimal budget,
        BigDecimal budgetAmount,
        CurrencyCode budgetCurrency,
        DestinationSummary mainDestination,
        List<ActivityCategory> preferences,
        CurrencyCode currency,
        Standing standing,
        TravelTheme theme,
        BigDecimal exchangeRate,
        LocalDate exchangeRateDate,
        String exchangeRateSource,
        List<ItineraryStopResponse> stops,
        List<ItineraryItemResponse> items,
        BudgetBreakdownResponse budgetBreakdown,
        Instant createdAt,
        Instant updatedAt
) {
}
