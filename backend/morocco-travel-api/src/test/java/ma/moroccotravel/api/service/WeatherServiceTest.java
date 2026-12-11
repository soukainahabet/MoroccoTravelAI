package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.WeatherResponse;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.weather.OpenMeteoClient;
import ma.moroccotravel.api.weather.OpenMeteoForecast;
import ma.moroccotravel.api.weather.WeatherProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Météo : coordonnées obligatoires, désactivation, cache mémoire à durée limitée. */
@ExtendWith(MockitoExtension.class)
class WeatherServiceTest {

    private static final Instant T0 = Instant.parse("2026-12-10T12:00:00Z");

    @Mock
    private DestinationRepository destinationRepository;
    @Mock
    private OpenMeteoClient client;

    private final MutableClock clock = new MutableClock(T0);

    private static WeatherProperties properties(boolean enabled) {
        return new WeatherProperties(enabled, "http://meteo.test", Duration.ofSeconds(1), Duration.ofSeconds(1),
                Duration.ofMinutes(30), 10, 2);
    }

    private static OpenMeteoForecast forecast() {
        return new OpenMeteoForecast("Africa/Casablanca",
                new OpenMeteoForecast.Current("2026-12-10T13:00", 19.5, 12.0, 1),
                new OpenMeteoForecast.Daily(List.of("2026-12-10", "2026-12-11"), List.of(1, 61),
                        List.of(21.0, 18.0), List.of(9.0, 8.5), List.of(0, 80)));
    }

    private Destination located(Long id) {
        Destination destination = Fixtures.destination(id);
        destination.setLatitude(31.6258);
        destination.setLongitude(-7.9891);
        return destination;
    }

    private WeatherService service;

    @BeforeEach
    void setUp() {
        service = new WeatherService(destinationRepository, client, properties(true), clock);
    }

    @Test
    void forecast_isMappedDayByDay() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(located(1L)));
        when(client.forecast(31.6258, -7.9891)).thenReturn(forecast());

        WeatherResponse response = service.forDestination(1L);

        assertThat(response.source()).isEqualTo("Open-Meteo");
        assertThat(response.current().temperature()).isEqualTo(19.5);
        assertThat(response.daily()).hasSize(2);
        assertThat(response.daily().get(1).date()).isEqualTo(LocalDate.of(2026, 12, 11));
        assertThat(response.daily().get(1).precipitationProbabilityMax()).isEqualTo(80);
        assertThat(response.fetchedAt()).isEqualTo(T0);
    }

    @Test
    void cache_avoidsSecondCall_untilTtlExpires() {
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(located(1L)));
        when(client.forecast(31.6258, -7.9891)).thenReturn(forecast());

        service.forDestination(1L);
        clock.advance(Duration.ofMinutes(29));
        service.forDestination(1L);
        verify(client, times(1)).forecast(anyDouble(), anyDouble());

        clock.advance(Duration.ofMinutes(2));
        assertThat(service.forDestination(1L).fetchedAt()).isEqualTo(T0.plus(Duration.ofMinutes(31)));
        verify(client, times(2)).forecast(anyDouble(), anyDouble());
        assertThat(service.cacheSize()).isEqualTo(1);
    }

    @Test
    void destinationWithoutCoordinates_isUnprocessable_withoutCallingProvider() {
        when(destinationRepository.findById(2L)).thenReturn(Optional.of(Fixtures.destination(2L)));

        assertThatThrownBy(() -> service.forDestination(2L)).isInstanceOf(OperationNotAllowedException.class);
        verify(client, never()).forecast(anyDouble(), anyDouble());
    }

    @Test
    void disabled_returnsServiceUnavailable_withoutCallingProvider() {
        WeatherService disabled = new WeatherService(destinationRepository, client, properties(false), clock);
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(located(1L)));

        assertThatThrownBy(() -> disabled.forDestination(1L)).isInstanceOf(ExternalServiceException.class);
        verify(client, never()).forecast(anyDouble(), anyDouble());
    }

    @Test
    void unreadableProviderDate_isServiceUnavailable() {
        assertThatThrownBy(() -> WeatherService.daily(new OpenMeteoForecast.Daily(List.of("pas-une-date"),
                null, null, null, null))).isInstanceOf(ExternalServiceException.class);
    }

    /** Horloge réglable pour tester l'expiration du cache sans attendre. */
    private static final class MutableClock extends Clock {
        private Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
