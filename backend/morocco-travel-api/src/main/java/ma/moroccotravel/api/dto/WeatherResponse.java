package ma.moroccotravel.api.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * Météo actuelle et prévisions quotidiennes d'une destination (source : Open-Meteo, données non stockées).
 *
 * @param fetchedAt instant de l'appel au fournisseur (les réponses sont mises en cache quelques minutes)
 */
public record WeatherResponse(
        Long destinationId,
        String destinationName,
        double latitude,
        double longitude,
        String timezone,
        Current current,
        List<Daily> daily,
        String source,
        Instant fetchedAt
) {

    /** Conditions actuelles ; {@code time} en heure locale de la destination ("yyyy-MM-ddTHH:mm"). */
    public record Current(String time, Double temperature, Double windSpeed, Integer weatherCode) {
    }

    /** Prévision d'une journée (températures en °C, probabilité de précipitations en %). */
    public record Daily(LocalDate date, Double temperatureMax, Double temperatureMin,
                        Integer precipitationProbabilityMax, Integer weatherCode) {
    }
}
