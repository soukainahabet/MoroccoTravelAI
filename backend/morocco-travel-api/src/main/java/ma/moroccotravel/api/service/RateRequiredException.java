package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.CurrencyCode;

/**
 * Signal interne (jamais renvoyé au client) : l'écriture d'un itinéraire demande le taux du jour de {@code currency},
 * qui ne lui a pas été fourni. Levée dans la transaction avant toute modification ; la transaction est annulée et
 * {@link ItineraryCommandService} obtient le taux hors transaction avant de rejouer l'écriture.
 */
final class RateRequiredException extends RuntimeException {

    private final transient CurrencyCode currency;

    RateRequiredException(CurrencyCode currency) {
        super("Taux de change " + currency + " requis", null, false, false);
        this.currency = currency;
    }

    CurrencyCode currency() {
        return currency;
    }
}
