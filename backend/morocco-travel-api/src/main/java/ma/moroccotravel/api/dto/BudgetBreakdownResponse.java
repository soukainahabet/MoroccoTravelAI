package ma.moroccotravel.api.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Budget d'un itinéraire calculé par le serveur (montants en MAD, au centime) : 40 % hébergement, 30 % restauration,
 * 30 % transport et visites. Les dépenses estimées ne viennent que des prix publiés au catalogue ; un prix inconnu est
 * exclu et compté ({@code unknownPriceCount}, {@code complete = false} : {@code remaining} est alors un majorant).
 * Sans budget ({@code budget} nul), seules les dépenses estimées sont données. {@code daily} : un élément par jour
 * quand les deux dates sont connues ; {@code unscheduled} : dépenses des étapes sans date (« À planifier »), comptées
 * dans les totaux et les enveloppes.
 */
public record BudgetBreakdownResponse(
        String currency,
        BigDecimal budget,
        BigDecimal estimatedSpent,
        BigDecimal remaining,
        boolean overBudget,
        boolean complete,
        int unknownPriceCount,
        int travelers,
        Integer dayCount,
        Integer nightCount,
        BigDecimal dailyAverage,
        List<BudgetEnvelopeResponse> envelopes,
        List<BudgetDayResponse> daily,
        BudgetAmounts unscheduled,
        List<String> warnings
) {

    /** Copie avec un avertissement ajouté en tête. */
    public BudgetBreakdownResponse withWarningFirst(String warning) {
        List<String> all = new java.util.ArrayList<>();
        all.add(warning);
        all.addAll(warnings);
        return new BudgetBreakdownResponse(currency, budget, estimatedSpent, remaining, overBudget, complete,
                unknownPriceCount, travelers, dayCount, nightCount, dailyAverage, envelopes, daily, unscheduled,
                List.copyOf(all));
    }
}
