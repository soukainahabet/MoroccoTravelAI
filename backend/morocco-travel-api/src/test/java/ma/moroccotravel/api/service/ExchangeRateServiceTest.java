package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exchange.ExchangeRateClient;
import ma.moroccotravel.api.exchange.ExchangeRateLimitedException;
import ma.moroccotravel.api.exchange.ExchangeRateProperties;
import ma.moroccotravel.api.exchange.ExchangeRateTable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Cache des taux : horloge contrôlée, client simulé, aucun appel réseau. */
class ExchangeRateServiceTest {

    /** Taux publiés le 20 décembre 2026 à 00:02 UTC, prochaine mise à jour le 21 à 00:26 UTC. */
    private static final Instant UPDATED = Instant.parse("2026-12-20T00:02:31Z");
    private static final Instant NEXT = Instant.parse("2026-12-21T00:26:21Z");

    private final MutableClock clock = new MutableClock(Instant.parse("2026-12-20T09:00:00Z"));
    private final ExchangeRateClient client = mock(ExchangeRateClient.class);
    private ExchangeRateService service;

    private static ExchangeRateTable table(Instant updated, Instant next, String eur) {
        return new ExchangeRateTable(Map.of(
                CurrencyCode.EUR, new BigDecimal(eur),
                CurrencyCode.USD, new BigDecimal("0.096788"),
                CurrencyCode.GBP, new BigDecimal("0.07577"),
                CurrencyCode.SAR, new BigDecimal("0.362954"),
                CurrencyCode.AED, new BigDecimal("0.355453")), updated, next);
    }

    private static ExchangeRateProperties properties(boolean enabled) {
        return new ExchangeRateProperties(enabled, "http://rates.test", Duration.ofSeconds(3), Duration.ofSeconds(5),
                Duration.ofDays(3), Duration.ofMinutes(2));
    }

    @BeforeEach
    void setUp() {
        service = new ExchangeRateService(client, properties(true), clock);
    }

    @Test
    void givesTheRate_withTheProviderDate_andTheSource() {
        when(client.latestMadRates()).thenReturn(table(UPDATED, NEXT, "0.090582"));

        ExchangeRateService.Snapshot eur = service.currentRate(CurrencyCode.EUR);

        assertThat(eur.currency()).isEqualTo(CurrencyCode.EUR);
        assertThat(eur.rate()).isEqualTo(new BigDecimal("0.090582"));
        assertThat(eur.date()).isEqualTo(LocalDate.of(2026, 12, 20));
        assertThat(eur.source()).isEqualTo("ExchangeRate-API (open.er-api.com)");
    }

    @Test
    void callsTheProviderOnce_untilItsAnnouncedUpdate() {
        when(client.latestMadRates()).thenReturn(table(UPDATED, NEXT, "0.090582"),
                table(NEXT, NEXT.plus(Duration.ofDays(1)), "0.091"));

        service.currentRate(CurrencyCode.EUR);
        clock.set(Instant.parse("2026-12-20T23:59:00Z"));
        service.currentRate(CurrencyCode.USD);
        service.currentRate(CurrencyCode.AED);
        verify(client, times(1)).latestMadRates();

        // Après la mise à jour annoncée (+ 10 minutes de marge) : nouvelle table.
        clock.set(NEXT.plus(Duration.ofMinutes(11)));
        assertThat(service.currentRate(CurrencyCode.EUR).rate()).isEqualTo(new BigDecimal("0.091"));
        verify(client, times(2)).latestMadRates();
    }

    @Test
    void neverCallsMoreThanOncePerHour_evenIfTheProviderIsLate() {
        Instant late = Instant.parse("2026-12-20T08:00:00Z");
        when(client.latestMadRates()).thenReturn(table(UPDATED, late, "0.090582"));

        service.currentRate(CurrencyCode.EUR);
        clock.advance(Duration.ofMinutes(59));
        service.currentRate(CurrencyCode.EUR);
        verify(client, times(1)).latestMadRates();
        clock.advance(Duration.ofMinutes(2));
        service.currentRate(CurrencyCode.EUR);
        verify(client, times(2)).latestMadRates();
    }

    @Test
    void afterAFailure_waitsBeforeRetrying_andKeepsUsingARecentTable() {
        when(client.latestMadRates())
                .thenReturn(table(UPDATED, NEXT, "0.090582"))
                .thenThrow(new ExternalServiceException("panne"))
                .thenReturn(table(NEXT, NEXT.plus(Duration.ofDays(1)), "0.091"));

        service.currentRate(CurrencyCode.EUR);
        clock.set(NEXT.plus(Duration.ofHours(1)));
        // Panne : la table de la veille (moins de 3 jours) reste utilisée, avec sa vraie date.
        ExchangeRateService.Snapshot stale = service.currentRate(CurrencyCode.EUR);
        assertThat(stale.rate()).isEqualTo(new BigDecimal("0.090582"));
        assertThat(stale.date()).isEqualTo(LocalDate.of(2026, 12, 20));
        // Pas de nouvel appel pendant 2 minutes.
        clock.advance(Duration.ofMinutes(1));
        service.currentRate(CurrencyCode.EUR);
        verify(client, times(2)).latestMadRates();
        clock.advance(Duration.ofMinutes(2));
        assertThat(service.currentRate(CurrencyCode.EUR).rate()).isEqualTo(new BigDecimal("0.091"));
        verify(client, times(3)).latestMadRates();
    }

    @Test
    void afterA429_waitsTwentyMinutes() {
        when(client.latestMadRates())
                .thenThrow(new ExchangeRateLimitedException("limite"))
                .thenReturn(table(UPDATED, NEXT, "0.090582"));

        assertThatThrownBy(() -> service.currentRate(CurrencyCode.EUR)).isInstanceOf(ExternalServiceException.class);
        clock.advance(Duration.ofMinutes(19));
        assertThatThrownBy(() -> service.currentRate(CurrencyCode.EUR)).isInstanceOf(ExternalServiceException.class);
        verify(client, times(1)).latestMadRates();
        clock.advance(Duration.ofMinutes(1));
        assertThat(service.currentRate(CurrencyCode.EUR).rate()).isEqualTo(new BigDecimal("0.090582"));
    }

    @Test
    void refusesRatesOlderThanThreeDays() {
        when(client.latestMadRates()).thenReturn(table(UPDATED, NEXT, "0.090582"))
                .thenThrow(new ExternalServiceException("panne"));

        service.currentRate(CurrencyCode.EUR);
        clock.set(UPDATED.plus(Duration.ofDays(3)));

        assertThatThrownBy(() -> service.currentRate(CurrencyCode.EUR))
                .isInstanceOf(ExternalServiceException.class)
                .hasMessage("Taux de change indisponible pour le moment : réessayez plus tard ou choisissez le dirham (MAD)");
    }

    @Test
    void providerDown_withoutAnyTable_isA503() {
        when(client.latestMadRates()).thenThrow(new ExternalServiceException("panne"));

        assertThatThrownBy(() -> service.currentRate(CurrencyCode.GBP)).isInstanceOf(ExternalServiceException.class);
    }

    @Test
    void disabled_orMad_neverCallsTheProvider() {
        ExchangeRateService disabled = new ExchangeRateService(client, properties(false), clock);

        assertThatThrownBy(() -> disabled.currentRate(CurrencyCode.EUR))
                .isInstanceOf(ExternalServiceException.class)
                .hasMessage("Conversion des devises désactivée : choisissez le dirham (MAD)");
        assertThatThrownBy(() -> service.currentRate(CurrencyCode.MAD)).isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(client);
    }

    /** Horloge réglable pour les tests. */
    static final class MutableClock extends Clock {
        private Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        void set(Instant instant) {
            now = instant;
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
