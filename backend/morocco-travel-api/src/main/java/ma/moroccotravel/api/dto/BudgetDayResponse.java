package ma.moroccotravel.api.dto;

import java.time.LocalDate;

/**
 * Budget d'un jour du séjour : part prévue de chaque enveloppe (hébergement réparti sur les nuits, restauration et
 * transport-visites sur les jours ; nul sans budget) et dépenses estimées du jour (la nuit compte le jour où elle
 * commence). {@code over} : dépenses du jour supérieures à sa part prévue.
 */
public record BudgetDayResponse(
        int dayNumber,
        LocalDate date,
        BudgetAmounts planned,
        BudgetAmounts estimated,
        boolean over
) {
}
