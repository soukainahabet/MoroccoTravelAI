package ma.moroccotravel.api.dto;

import java.math.BigDecimal;

/** Montants par enveloppe, en MAD, arrondis au centime ; {@code total} est leur somme exacte. */
public record BudgetAmounts(
        BigDecimal accommodation,
        BigDecimal food,
        BigDecimal transportAndVisits,
        BigDecimal total
) {
}
