package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exchange.ExchangeRateClient;
import ma.moroccotravel.api.exchange.ExchangeRateLimitedException;
import ma.moroccotravel.api.exchange.ExchangeRateProperties;
import ma.moroccotravel.api.exchange.ExchangeRateTable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

/**
 * Taux de change du jour, gardés en mémoire (rien en base hors l'instantané de chaque itinéraire).
 * <ul>
 *   <li>Une seule table (base MAD, toutes les devises) ; le fournisseur ne la met à jour qu'une fois par jour : elle
 *       est redemandée après la mise à jour annoncée ({@code time_next_update}), et jamais plus d'une fois par heure.
 *       Aucun appel au démarrage, aucun appel pour MAD.</li>
 *   <li>Un seul appel à la fois (méthode synchronisée) : des requêtes simultanées n'interrogent pas le fournisseur
 *       plusieurs fois.</li>
 *   <li>Échec : pas de nouvel appel avant {@code app.exchange.retry-delay} (20 minutes après une réponse 429, règle
 *       du fournisseur) ; la dernière table reste utilisée tant qu'elle a moins de {@code app.exchange.max-age}
 *       (3 jours), sinon 503.</li>
 * </ul>
 */
@Service
public class ExchangeRateService {

    private static final Logger log = LoggerFactory.getLogger(ExchangeRateService.class);
    /** Source enregistrée avec chaque taux (attribution : « Rates By Exchange Rate API »). */
    public static final String SOURCE = "ExchangeRate-API (open.er-api.com)";
    static final Duration RATE_LIMIT_PAUSE = Duration.ofMinutes(20);
    static final Duration MIN_REFRESH_INTERVAL = Duration.ofHours(1);
    /** Marge après la mise à jour annoncée, le temps que le fournisseur publie les nouveaux taux. */
    static final Duration PUBLICATION_MARGIN = Duration.ofMinutes(10);

    private final ExchangeRateClient client;
    private final ExchangeRateProperties properties;
    private final Clock clock;

    private ExchangeRateTable table;
    private Instant refreshAt = Instant.MIN;
    private Instant retryNotBefore = Instant.MIN;

    public ExchangeRateService(ExchangeRateClient client, ExchangeRateProperties properties, Clock clock) {
        this.client = client;
        this.properties = properties;
        this.clock = clock;
    }

    /** Taux figé dans un itinéraire : 1 MAD = {@code rate} {@code currency}, à la date du fournisseur (UTC). */
    public record Snapshot(CurrencyCode currency, BigDecimal rate, LocalDate date, String source) {
    }

    /**
     * Taux actuel d'une devise autre que MAD.
     *
     * @throws ExternalServiceException conversion désactivée, ou aucun taux de moins de {@code max-age} (503)
     */
    public synchronized Snapshot currentRate(CurrencyCode currency) {
        if (currency == null || currency == CurrencyCode.MAD) {
            throw new IllegalArgumentException("Le dirham (MAD) ne demande aucun taux de change");
        }
        if (!properties.enabled()) {
            throw new ExternalServiceException(
                    "Conversion des devises désactivée : choisissez le dirham (MAD)");
        }
        Instant now = clock.instant();
        if ((table == null || !now.isBefore(refreshAt)) && !now.isBefore(retryNotBefore)) {
            refresh(now);
        }
        if (table == null || !table.updatedAt().plus(properties.maxAge()).isAfter(now)) {
            throw new ExternalServiceException(
                    "Taux de change indisponible pour le moment : réessayez plus tard ou choisissez le dirham (MAD)");
        }
        return new Snapshot(currency, table.rates().get(currency),
                LocalDate.ofInstant(table.updatedAt(), ZoneOffset.UTC), SOURCE);
    }

    private void refresh(Instant now) {
        try {
            ExchangeRateTable fetched = client.latestMadRates();
            table = fetched;
            Instant announced = fetched.nextUpdateAt().plus(PUBLICATION_MARGIN);
            Instant earliest = now.plus(MIN_REFRESH_INTERVAL);
            refreshAt = announced.isAfter(earliest) ? announced : earliest;
        } catch (ExternalServiceException ex) {
            retryNotBefore = now.plus(ex instanceof ExchangeRateLimitedException
                    ? RATE_LIMIT_PAUSE
                    : properties.retryDelay());
            log.warn("Taux de change non actualisés, nouvel essai après {}", retryNotBefore);
        }
    }
}
