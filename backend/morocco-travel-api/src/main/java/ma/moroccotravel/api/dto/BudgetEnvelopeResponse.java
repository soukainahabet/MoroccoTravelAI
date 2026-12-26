package ma.moroccotravel.api.dto;

import java.math.BigDecimal;

/**
 * Une enveloppe du budget : montant prévu (part du budget global, nul sans budget), dépenses estimées à partir des
 * prix publiés, reste (négatif = dépassement, nul sans budget). {@code includesTransportProvision} : l'enveloppe
 * contient la provision transport, qui n'est jamais estimée (aucune donnée de transport au catalogue).
 */
public record BudgetEnvelopeResponse(
        BudgetCategory category,
        int sharePercent,
        BigDecimal planned,
        BigDecimal estimated,
        BigDecimal remaining,
        boolean over,
        boolean includesTransportProvision
) {
}
