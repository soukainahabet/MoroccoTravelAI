package ma.moroccotravel.api.exchange;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

/**
 * Paramètres des taux de change ({@code app.exchange.*}). Fournisseur : ExchangeRate-API Open Access (sans clé,
 * mise à jour une fois par jour, attribution obligatoire, redistribution des taux interdite : aucun endpoint public
 * ne les expose).
 *
 * @param enabled        false : aucune conversion, une devise autre que MAD est refusée (503)
 * @param baseUrl        URL du fournisseur (surchargeable par EXCHANGE_BASE_URL)
 * @param connectTimeout délai maximal d'établissement de la connexion
 * @param readTimeout    délai maximal d'attente de la réponse
 * @param maxAge         âge maximal d'un taux utilisable (date de mise à jour du fournisseur) ; au-delà : 503
 * @param retryDelay     attente avant un nouvel appel après un échec (20 minutes après une réponse 429)
 */
@ConfigurationProperties("app.exchange")
public record ExchangeRateProperties(
        @DefaultValue("true") boolean enabled,
        @DefaultValue("https://open.er-api.com") String baseUrl,
        @DefaultValue("3s") Duration connectTimeout,
        @DefaultValue("5s") Duration readTimeout,
        @DefaultValue("3d") Duration maxAge,
        @DefaultValue("2m") Duration retryDelay
) {

    public ExchangeRateProperties {
        if (maxAge.isNegative() || maxAge.isZero()) {
            throw new IllegalArgumentException("app.exchange.max-age doit être positif");
        }
        if (retryDelay.isNegative()) {
            throw new IllegalArgumentException("app.exchange.retry-delay ne peut pas être négatif");
        }
    }
}
