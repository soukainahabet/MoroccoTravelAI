package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.AssistantRateLimitProperties;
import ma.moroccotravel.api.exception.RateLimitExceededException;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Quota de générations IA par utilisateur : fenêtre glissante, utilisateurs indépendants, message et délai. */
class AssistantRateLimiterTest {

    /** Horloge réglable. */
    private static final class MutableClock extends Clock {
        private Instant now = Instant.parse("2027-01-10T10:00:00Z");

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

    private final MutableClock clock = new MutableClock();

    private AssistantRateLimiter limiter(boolean enabled, int max, Duration window) {
        return new AssistantRateLimiter(new AssistantRateLimitProperties(enabled, max, window), clock);
    }

    @Test
    void acceptsUpToTheLimit_thenRefusesWith429Message_andRetryAfter() {
        AssistantRateLimiter limiter = limiter(true, 3, Duration.ofHours(1));
        for (int i = 0; i < 3; i++) {
            clock.advance(Duration.ofMinutes(10));
            limiter.acquire(7L);
        }

        assertThatThrownBy(() -> limiter.acquire(7L))
                .isInstanceOf(RateLimitExceededException.class)
                .hasMessage("Limite atteinte : 3 générations de programme au plus par heure. Réessayez dans 40 minutes.")
                .satisfies(e -> assertThat(((RateLimitExceededException) e).getRetryAfter())
                        .isEqualTo(Duration.ofMinutes(40)));
    }

    @Test
    void usersHaveIndependentQuotas() {
        AssistantRateLimiter limiter = limiter(true, 1, Duration.ofHours(1));
        limiter.acquire(7L);

        assertThatCode(() -> limiter.acquire(8L)).doesNotThrowAnyException();
        assertThatThrownBy(() -> limiter.acquire(7L)).isInstanceOf(RateLimitExceededException.class);
        assertThatThrownBy(() -> limiter.acquire(8L)).isInstanceOf(RateLimitExceededException.class);
    }

    @Test
    void slidingWindow_freesACallWhenItExpires_andRefusedCallsAreNotCounted() {
        AssistantRateLimiter limiter = limiter(true, 2, Duration.ofMinutes(30));
        limiter.acquire(7L);
        clock.advance(Duration.ofMinutes(20));
        limiter.acquire(7L);
        for (int i = 0; i < 5; i++) {
            assertThatThrownBy(() -> limiter.acquire(7L)).isInstanceOf(RateLimitExceededException.class)
                    .hasMessageContaining("par période de 30 minutes").hasMessageContaining("10 minutes");
        }

        clock.advance(Duration.ofMinutes(10));
        assertThatCode(() -> limiter.acquire(7L)).doesNotThrowAnyException();
        assertThatThrownBy(() -> limiter.acquire(7L)).isInstanceOf(RateLimitExceededException.class);
    }

    @Test
    void lastMinute_saysOneMinute_andRetryAfterIsAtLeastOneSecond() {
        AssistantRateLimiter limiter = limiter(true, 1, Duration.ofMinutes(5));
        limiter.acquire(7L);
        clock.advance(Duration.ofMinutes(5).minusMillis(200));

        assertThatThrownBy(() -> limiter.acquire(7L))
                .hasMessageEndingWith("Réessayez dans 1 minute.")
                .satisfies(e -> assertThat(((RateLimitExceededException) e).getRetryAfter())
                        .isEqualTo(Duration.ofSeconds(1)));
    }

    @Test
    void disabled_neverRefuses_andStoresNothing() {
        AssistantRateLimiter limiter = limiter(false, 1, Duration.ofHours(1));
        for (int i = 0; i < 20; i++) {
            limiter.acquire(7L);
        }
        assertThat(limiter.trackedUsers()).isZero();
    }

    @Test
    void expiredUsersArePurged_onlyTheUserIdAndCallTimesAreKept() {
        AssistantRateLimiter limiter = limiter(true, 5, Duration.ofMinutes(1));
        for (long user = 1; user <= 1_001; user++) {
            limiter.acquire(user);
        }
        clock.advance(Duration.ofMinutes(2));

        limiter.acquire(5_000L);

        assertThat(limiter.trackedUsers()).isEqualTo(1);
    }

    @Test
    void invalidSettings_areRejectedAtStartup() {
        assertThatThrownBy(() -> new AssistantRateLimitProperties(true, 0, Duration.ofHours(1)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new AssistantRateLimitProperties(true, 10, Duration.ofSeconds(10)))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
