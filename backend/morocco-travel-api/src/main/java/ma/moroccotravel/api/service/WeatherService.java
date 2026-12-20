package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.WeatherResponse;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.weather.MoroccoBounds;
import ma.moroccotravel.api.weather.OpenMeteoClient;
import ma.moroccotravel.api.weather.OpenMeteoForecast;
import ma.moroccotravel.api.weather.WeatherProperties;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Météo d'une destination, ou d'une position au Maroc, à partir de coordonnées GPS. Les prévisions sont gardées en mémoire
 * ({@code app.weather.cache-ttl}) : rien n'est écrit en base, et le fournisseur n'est pas sollicité à chaque requête.
 * Pas de transaction : la destination est lue seule, avant l'appel HTTP (aucune connexion retenue pendant l'appel).
 */
@Service
public class WeatherService {

    static final String SOURCE = "Open-Meteo";

    private final DestinationRepository destinationRepository;
    private final OpenMeteoClient client;
    private final WeatherProperties properties;
    private final Clock clock;
    private final Map<String, CachedForecast> cache = new ConcurrentHashMap<>();

    public WeatherService(DestinationRepository destinationRepository, OpenMeteoClient client,
                          WeatherProperties properties, Clock clock) {
        this.destinationRepository = destinationRepository;
        this.client = client;
        this.properties = properties;
        this.clock = clock;
    }

    public WeatherResponse forDestination(Long destinationId) {
        Destination destination = destinationRepository.findById(destinationId)
                .orElseThrow(() -> new ResourceNotFoundException("Destination", destinationId));
        if (destination.getLatitude() == null || destination.getLongitude() == null) {
            throw new OperationNotAllowedException(
                    "Météo indisponible : les coordonnées GPS de cette destination ne sont pas renseignées");
        }
        if (!properties.enabled()) {
            throw new ExternalServiceException("Service météo désactivé");
        }
        double latitude = destination.getLatitude();
        double longitude = destination.getLongitude();
        CachedForecast cached = cachedForecast(latitude, longitude);
        return toResponse(destination.getId(), destination.getName(), latitude, longitude, cached);
    }

    /**
     * Météo autour d'une position (accueil) : coordonnées finies, dans {@link MoroccoBounds}, sinon 400. Elles sont
     * arrondies au centième de degré (~1 km) avant tout usage : seule cette valeur est transmise au fournisseur,
     * servie comme clé du cache et renvoyée. Elles ne sont ni stockées en base ni journalisées.
     */
    public WeatherResponse forPosition(Double latitude, Double longitude) {
        if (latitude == null || longitude == null) {
            throw new InvalidRequestException("Les paramètres 'latitude' et 'longitude' sont obligatoires");
        }
        if (!Double.isFinite(latitude) || !Double.isFinite(longitude)) {
            throw new InvalidRequestException("Coordonnées invalides : 'latitude' et 'longitude' doivent être des nombres finis");
        }
        double roundedLatitude = roundToHundredth(latitude);
        double roundedLongitude = roundToHundredth(longitude);
        if (!MoroccoBounds.contains(roundedLatitude, roundedLongitude)) {
            throw new InvalidRequestException("Météo locale disponible uniquement pour une position au Maroc");
        }
        if (!properties.enabled()) {
            throw new ExternalServiceException("Service météo désactivé");
        }
        CachedForecast cached = cachedForecast(roundedLatitude, roundedLongitude);
        return toResponse(null, null, roundedLatitude, roundedLongitude, cached);
    }

    static double roundToHundredth(double coordinate) {
        return BigDecimal.valueOf(coordinate).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    /** Clé arrondie au centième de degré (~1 km) : des destinations voisines partagent la même prévision. */
    private CachedForecast cachedForecast(double latitude, double longitude) {
        String key = String.format(Locale.ROOT, "%.2f,%.2f", latitude, longitude);
        Instant now = clock.instant();
        CachedForecast cached = cache.get(key);
        if (cached != null && cached.expiresAt().isAfter(now)) {
            return cached;
        }
        OpenMeteoForecast forecast = client.forecast(latitude, longitude);
        CachedForecast fresh = new CachedForecast(forecast, now, now.plus(properties.cacheTtl()));
        evictIfFull(now);
        cache.put(key, fresh);
        return fresh;
    }

    /** Borne la mémoire : retire les entrées expirées, puis vide le cache s'il est encore plein. */
    private void evictIfFull(Instant now) {
        if (cache.size() < properties.cacheMaxEntries()) {
            return;
        }
        cache.values().removeIf(entry -> !entry.expiresAt().isAfter(now));
        if (cache.size() >= properties.cacheMaxEntries()) {
            cache.clear();
        }
    }

    int cacheSize() {
        return cache.size();
    }

    private static WeatherResponse toResponse(Long destinationId, String destinationName, double latitude,
                                              double longitude, CachedForecast cached) {
        OpenMeteoForecast forecast = cached.forecast();
        WeatherResponse.Current current = forecast.current() == null ? null : new WeatherResponse.Current(
                forecast.current().time(), forecast.current().temperature(), forecast.current().windSpeed(),
                forecast.current().weatherCode());
        return new WeatherResponse(destinationId, destinationName, latitude, longitude,
                forecast.timezone(), current, daily(forecast.daily()), SOURCE, cached.fetchedAt());
    }

    /** Les tableaux "daily" d'Open-Meteo sont parallèles : l'index i décrit le jour time[i]. */
    static List<WeatherResponse.Daily> daily(OpenMeteoForecast.Daily daily) {
        if (daily == null || daily.time() == null) {
            return List.of();
        }
        List<WeatherResponse.Daily> days = new ArrayList<>();
        try {
            for (int i = 0; i < daily.time().size(); i++) {
                days.add(new WeatherResponse.Daily(LocalDate.parse(daily.time().get(i)),
                        at(daily.temperatureMax(), i), at(daily.temperatureMin(), i),
                        at(daily.precipitationProbabilityMax(), i), at(daily.weatherCode(), i)));
            }
        } catch (DateTimeParseException | NullPointerException ex) {
            throw new ExternalServiceException("Réponse du service météo illisible");
        }
        return List.copyOf(days);
    }

    private static <T> T at(List<T> values, int index) {
        return values != null && index < values.size() ? values.get(index) : null;
    }

    private record CachedForecast(OpenMeteoForecast forecast, Instant fetchedAt, Instant expiresAt) {
    }
}
