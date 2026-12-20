package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.WeatherResponse;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.repository.DestinationRepository;
import ma.moroccotravel.api.weather.MoroccoBounds;
import ma.moroccotravel.api.weather.OpenMeteoClient;
import ma.moroccotravel.api.weather.OpenMeteoForecast;
import ma.moroccotravel.api.weather.WeatherProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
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

    // ---------- Météo par position (GET /api/weather) ----------

    @Test
    void position_inMorocco_isRoundedToHundredth_beforeCallingProvider() {
        when(client.forecast(31.63, -7.99)).thenReturn(forecast());

        WeatherResponse response = service.forPosition(31.625849, -7.989137);

        verify(client).forecast(31.63, -7.99);
        assertThat(response.latitude()).isEqualTo(31.63);
        assertThat(response.longitude()).isEqualTo(-7.99);
        assertThat(response.destinationId()).isNull();
        assertThat(response.destinationName()).isNull();
        assertThat(response.source()).isEqualTo("Open-Meteo");
        assertThat(response.current().temperature()).isEqualTo(19.5);
        assertThat(response.daily()).hasSize(2);
        assertThat(response.fetchedAt()).isEqualTo(T0);
        verify(destinationRepository, never()).findById(org.mockito.ArgumentMatchers.anyLong());
    }

    @Test
    void position_reusesTheCache_forNearbyPositions_andSharesItWithDestinations() {
        when(client.forecast(31.63, -7.99)).thenReturn(forecast());
        when(destinationRepository.findById(1L)).thenReturn(Optional.of(located(1L)));

        service.forPosition(31.6301, -7.9899);
        service.forPosition(31.6260, -7.9940);
        service.forDestination(1L); // 31.6258, -7.9891 : même case de 0,01°
        clock.advance(Duration.ofMinutes(10));
        service.forPosition(31.63, -7.99);

        verify(client, times(1)).forecast(anyDouble(), anyDouble());
        assertThat(service.cacheSize()).isEqualTo(1);
    }

    @Test
    void position_missingCoordinates_isBadRequest_withoutCallingProvider() {
        assertThatThrownBy(() -> service.forPosition(null, -7.99)).isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> service.forPosition(31.63, null)).isInstanceOf(InvalidRequestException.class);
        verify(client, never()).forecast(anyDouble(), anyDouble());
    }

    @ParameterizedTest
    @CsvSource({"NaN, -7.99", "31.63, NaN", "Infinity, -7.99", "31.63, -Infinity"})
    void position_nonFiniteCoordinates_areBadRequest(double latitude, double longitude) {
        assertThatThrownBy(() -> service.forPosition(latitude, longitude))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("nombres finis");
        verify(client, never()).forecast(anyDouble(), anyDouble());
    }

    @ParameterizedTest(name = "{2}")
    @CsvSource({
            "48.86, 2.35, Paris",
            "40.42, -3.70, Madrid",
            "36.75, 3.06, Alger",
            "18.09, -15.98, Nouakchott",
            "36.14, -5.35, Gibraltar",
            "95.00, -7.00, latitude impossible",
            "31.00, -190.00, longitude impossible",
            "20.49, -16.00, juste au sud de la borne",
            "31.00, -0.89, juste à l'est de la borne"
    })
    void position_outsideMorocco_isBadRequest_withoutCallingProvider(double latitude, double longitude, String place) {
        assertThatThrownBy(() -> service.forPosition(latitude, longitude))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Météo locale disponible uniquement pour une position au Maroc");
        verify(client, never()).forecast(anyDouble(), anyDouble());
    }

    @ParameterizedTest(name = "{2}")
    @CsvSource({
            "35.78, -5.81, Tanger",
            "34.02, -6.84, Rabat",
            "33.57, -7.59, Casablanca",
            "34.68, -1.91, Oujda",
            "32.11, -1.23, Figuig",
            "31.08, -4.01, Merzouga",
            "27.15, -13.20, Laâyoune",
            "23.68, -15.96, Dakhla",
            "20.77, -17.05, Lagouira"
    })
    void position_inMorocco_isAccepted(double latitude, double longitude, String place) {
        assertThat(MoroccoBounds.contains(latitude, longitude)).as(place).isTrue();
        when(client.forecast(anyDouble(), anyDouble())).thenReturn(forecast());

        assertThat(service.forPosition(latitude, longitude).source()).isEqualTo("Open-Meteo");
    }

    @Test
    void position_boundsAreInclusive() {
        assertThat(MoroccoBounds.contains(MoroccoBounds.MIN_LATITUDE, MoroccoBounds.MIN_LONGITUDE)).isTrue();
        assertThat(MoroccoBounds.contains(MoroccoBounds.MAX_LATITUDE, MoroccoBounds.MAX_LONGITUDE)).isTrue();
        assertThat(MoroccoBounds.contains(MoroccoBounds.MAX_LATITUDE + 0.01, -5.0)).isFalse();
        assertThat(MoroccoBounds.contains(30.0, MoroccoBounds.MIN_LONGITUDE - 0.01)).isFalse();
    }

    @Test
    void position_roundingHappensBeforeTheBoundsCheck() {
        // 35.996 s'arrondit à 36.00 (borne incluse) ; 36.006 à 36.01 (hors borne).
        when(client.forecast(36.0, -5.5)).thenReturn(forecast());
        assertThat(service.forPosition(35.996, -5.5).latitude()).isEqualTo(36.0);
        assertThatThrownBy(() -> service.forPosition(36.006, -5.5)).isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void position_providerDown_isServiceUnavailable() {
        when(client.forecast(31.63, -7.99))
                .thenThrow(new ExternalServiceException("Service météo momentanément indisponible"));

        assertThatThrownBy(() -> service.forPosition(31.63, -7.99))
                .isInstanceOf(ExternalServiceException.class)
                .hasMessage("Service météo momentanément indisponible");
        assertThat(service.cacheSize()).isZero();
    }

    @Test
    void position_disabled_isServiceUnavailable_withoutCallingProvider() {
        WeatherService disabled = new WeatherService(destinationRepository, client, properties(false), clock);

        assertThatThrownBy(() -> disabled.forPosition(31.63, -7.99)).isInstanceOf(ExternalServiceException.class);
        verify(client, never()).forecast(anyDouble(), anyDouble());
    }

    @Test
    void roundToHundredth_roundsHalfAwayFromZero() {
        assertThat(WeatherService.roundToHundredth(31.625)).isEqualTo(31.63);
        assertThat(WeatherService.roundToHundredth(-7.985)).isEqualTo(-7.99);
        assertThat(WeatherService.roundToHundredth(-7.98499)).isEqualTo(-7.98);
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
