package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.VisionProperties;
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

/** Quota de reconnaissances par utilisateur, fenêtre glissante, appel refusé non compté. */
class VisionRateLimiterTest {

    /** Horloge réglable. */
    private static final class MutableClock extends Clock {
        private Instant now = Instant.parse("2026-12-22T10:00:00Z");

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

    private VisionRateLimiter limiter(boolean enabled, int max) {
        return new VisionRateLimiter(new VisionProperties(0.6, enabled, max, Duration.ofHours(1)), clock);
    }

    @Test
    void quota_isPerUser_andRefusalCarriesRetryAfter() {
        VisionRateLimiter limiter = limiter(true, 2);
        limiter.acquire(7L);
        clock.now = clock.now.plusSeconds(600);
        limiter.acquire(7L);

        assertThatThrownBy(() -> limiter.acquire(7L))
                .isInstanceOf(RateLimitExceededException.class)
                .hasMessageContaining("2 reconnaissances")
                .satisfies(e -> assertThat(((RateLimitExceededException) e).getRetryAfter()).isEqualTo(Duration.ofMinutes(50)));
        assertThatCode(() -> limiter.acquire(8L)).doesNotThrowAnyException();
    }

    @Test
    void slidingWindow_freesSlots_andRefusedCallsAreNotCounted() {
        VisionRateLimiter limiter = limiter(true, 1);
        limiter.acquire(7L);
        for (int i = 0; i < 3; i++) {
            assertThatThrownBy(() -> limiter.acquire(7L)).isInstanceOf(RateLimitExceededException.class);
        }

        clock.now = clock.now.plus(Duration.ofHours(1)).plusSeconds(1);

        assertThatCode(() -> limiter.acquire(7L)).doesNotThrowAnyException();
        assertThat(limiter.trackedUsers()).isEqualTo(1);
    }

    @Test
    void disabled_neverRefuses() {
        VisionRateLimiter limiter = limiter(false, 1);

        assertThatCode(() -> {
            for (int i = 0; i < 5; i++) {
                limiter.acquire(7L);
            }
        }).doesNotThrowAnyException();
        assertThat(limiter.trackedUsers()).isZero();
    }
}
