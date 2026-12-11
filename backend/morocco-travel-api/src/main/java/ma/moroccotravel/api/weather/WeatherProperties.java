package ma.moroccotravel.api.weather;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

/**
 * Paramètres de la météo ({@code app.weather.*}). Open-Meteo est gratuit et ne demande aucune clé d'API.
 *
 * @param enabled         false : l'endpoint météo répond 503 sans appeler le fournisseur
 * @param baseUrl         URL du fournisseur (surchargeable par WEATHER_BASE_URL, ex. instance auto-hébergée)
 * @param connectTimeout  délai maximal d'établissement de la connexion
 * @param readTimeout     délai maximal d'attente de la réponse
 * @param cacheTtl        durée de conservation en mémoire d'une prévision (rien n'est stocké en base)
 * @param cacheMaxEntries nombre maximal de positions gardées en cache
 * @param forecastDays    nombre de jours de prévision (1 à 16)
 */
@ConfigurationProperties("app.weather")
public record WeatherProperties(
        @DefaultValue("true") boolean enabled,
        @DefaultValue("https://api.open-meteo.com") String baseUrl,
        @DefaultValue("3s") Duration connectTimeout,
        @DefaultValue("5s") Duration readTimeout,
        @DefaultValue("30m") Duration cacheTtl,
        @DefaultValue("500") int cacheMaxEntries,
        @DefaultValue("7") int forecastDays
) {

    public WeatherProperties {
        if (forecastDays < 1 || forecastDays > 16) {
            throw new IllegalArgumentException("app.weather.forecast-days doit être compris entre 1 et 16");
        }
        if (cacheMaxEntries < 1) {
            throw new IllegalArgumentException("app.weather.cache-max-entries doit être positif");
        }
    }
}
