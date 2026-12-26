package ma.moroccotravel.api.exchange;

import ma.moroccotravel.api.entity.CurrencyCode;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;

/**
 * Taux du jour publiés par le fournisseur, base MAD : 1 MAD = {@code rates.get(devise)} unités de la devise.
 * Contient toutes les devises prises en charge sauf MAD, chacune strictement entre 0 et 1.
 *
 * @param updatedAt    date de mise à jour des taux chez le fournisseur
 * @param nextUpdateAt prochaine mise à jour annoncée par le fournisseur
 */
public record ExchangeRateTable(Map<CurrencyCode, BigDecimal> rates, Instant updatedAt, Instant nextUpdateAt) {

    public ExchangeRateTable {
        rates = Map.copyOf(rates);
    }
}
