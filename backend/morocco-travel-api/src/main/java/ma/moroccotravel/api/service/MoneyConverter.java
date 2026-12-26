package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.CurrencyCode;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

/**
 * Conversion entre le dirham (MAD, devise de stockage et du catalogue) et la devise d'affichage d'un itinéraire,
 * avec un taux figé : 1 MAD = {@code rate} unités de {@code currency}. Montants au centime, arrondi au plus proche
 * (HALF_UP).
 * <p>
 * Le taux doit être strictement compris entre 0 et 1 pour une devise autre que MAD (c'est le cas d'EUR, USD, GBP,
 * SAR et AED) : le budget stocké en MAD au centime redonne alors exactement le montant saisi dans la devise
 * ({@code fromMad(toMad(a)) == a}), car un centime de MAD vaut moins d'un centime de la devise. Un taux ≥ 1 casserait
 * cette garantie : il est refusé.
 */
public record MoneyConverter(CurrencyCode currency, BigDecimal rate) {

    /** Aucune conversion : montants en MAD. */
    public static final MoneyConverter MAD = new MoneyConverter(CurrencyCode.MAD, BigDecimal.ONE);

    public MoneyConverter {
        Objects.requireNonNull(currency, "currency");
        Objects.requireNonNull(rate, "rate");
        if (currency == CurrencyCode.MAD) {
            if (rate.compareTo(BigDecimal.ONE) != 0) {
                throw new IllegalArgumentException("Le taux du dirham vers lui-même vaut 1");
            }
        } else if (!isUsableRate(rate)) {
            throw new IllegalArgumentException("Taux de change hors limites (0 < taux < 1) : " + rate);
        }
    }

    /** Taux utilisable pour une devise autre que MAD : strictement entre 0 et 1. */
    public static boolean isUsableRate(BigDecimal rate) {
        return rate != null && rate.signum() > 0 && rate.compareTo(BigDecimal.ONE) < 0;
    }

    public boolean isMad() {
        return currency == CurrencyCode.MAD;
    }

    /** Montant exprimé dans la devise → MAD, au centime. */
    public BigDecimal toMad(BigDecimal amount) {
        return isMad() ? cents(amount) : amount.divide(rate, 2, RoundingMode.HALF_UP);
    }

    /** Montant en MAD → devise, au centime. */
    public BigDecimal fromMad(BigDecimal mad) {
        return cents(isMad() ? mad : mad.multiply(rate));
    }

    private static BigDecimal cents(BigDecimal amount) {
        return amount.setScale(2, RoundingMode.HALF_UP);
    }
}
