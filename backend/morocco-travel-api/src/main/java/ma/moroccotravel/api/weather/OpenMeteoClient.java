package ma.moroccotravel.api.weather;

import ma.moroccotravel.api.exception.ExternalServiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Locale;

/**
 * Client HTTP de l'API Open-Meteo (sans clé). Toute erreur (délai dépassé, réponse 4xx/5xx, JSON illisible)
 * devient une {@link ExternalServiceException} : l'API répond 503 sans exposer le détail technique.
 */
public class OpenMeteoClient {

    private static final Logger log = LoggerFactory.getLogger(OpenMeteoClient.class);
    static final String CURRENT_FIELDS = "temperature_2m,wind_speed_10m,weather_code";
    static final String DAILY_FIELDS = "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max";

    private final RestClient restClient;
    private final int forecastDays;

    /** @param restClient client déjà configuré (URL de base, délais) */
    public OpenMeteoClient(RestClient restClient, int forecastDays) {
        this.restClient = restClient;
        this.forecastDays = forecastDays;
    }

    public OpenMeteoForecast forecast(double latitude, double longitude) {
        try {
            OpenMeteoForecast forecast = restClient.get()
                    .uri(uri -> uri.path("/v1/forecast")
                            .queryParam("latitude", format(latitude))
                            .queryParam("longitude", format(longitude))
                            .queryParam("current", CURRENT_FIELDS)
                            .queryParam("daily", DAILY_FIELDS)
                            .queryParam("timezone", "auto")
                            .queryParam("forecast_days", forecastDays)
                            .build())
                    .retrieve()
                    .body(OpenMeteoForecast.class);
            if (forecast == null) {
                throw new ExternalServiceException("Réponse vide du service météo");
            }
            return forecast;
        } catch (RestClientException ex) {
            // Seul le type d'erreur est journalisé : le message de RestClient contient l'URL appelée, donc les
            // coordonnées, qui peuvent être la position d'un utilisateur (GET /api/weather).
            log.warn("Appel Open-Meteo en échec : {}", ex.getClass().getSimpleName());
            throw new ExternalServiceException("Service météo momentanément indisponible");
        }
    }

    /** Point décimal quelle que soit la locale du serveur ; 4 décimales (~11 m) suffisent. */
    static String format(double coordinate) {
        return String.format(Locale.ROOT, "%.4f", coordinate);
    }
}
