package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.VisionProperties;
import ma.moroccotravel.api.exception.RateLimitExceededException;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Quota de reconnaissances de monuments par utilisateur ({@code app.vision.rate-limit-*}), sur une fenêtre glissante,
 * en mémoire et par instance (mêmes limites assumées que {@link AssistantRateLimiter}). Un appel refusé n'est pas compté.
 */
@Component
public class VisionRateLimiter {

    private static final int SWEEP_THRESHOLD = 1_000;

    private final VisionProperties properties;
    private final Clock clock;
    private final Map<Long, Deque<Instant>> calls = new ConcurrentHashMap<>();

    public VisionRateLimiter(VisionProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    /** Compte un appel, ou le refuse (429 avec Retry-After) si le quota de l'utilisateur est atteint. */
    public void acquire(Long userId) {
        if (!properties.rateLimitEnabled()) {
            return;
        }
        Duration window = properties.rateLimitWindow();
        Instant now = clock.instant();
        Instant windowStart = now.minus(window);
        Instant[] oldest = new Instant[1];
        calls.compute(userId, (id, history) -> {
            Deque<Instant> recent = history == null ? new ArrayDeque<>() : history;
            while (!recent.isEmpty() && !recent.peekFirst().isAfter(windowStart)) {
                recent.pollFirst();
            }
            if (recent.size() >= properties.rateLimitMaxRequests()) {
                oldest[0] = recent.peekFirst();
            } else {
                recent.addLast(now);
            }
            return recent;
        });
        if (calls.size() > SWEEP_THRESHOLD) {
            for (Long id : calls.keySet()) {
                calls.computeIfPresent(id, (key, history) ->
                        history.isEmpty() || !history.peekLast().isAfter(windowStart) ? null : history);
            }
        }
        if (oldest[0] != null) {
            Duration wait = Duration.between(now, oldest[0].plus(window));
            Duration retryAfter = wait.compareTo(Duration.ofSeconds(1)) < 0 ? Duration.ofSeconds(1) : wait;
            long minutes = Math.max(1, (retryAfter.toSeconds() + 59) / 60);
            throw new RateLimitExceededException(("Limite atteinte : %d reconnaissances de monument au plus par "
                    + "période de %d minutes. Réessayez dans %d minute%s.").formatted(properties.rateLimitMaxRequests(),
                    Math.max(1, window.toMinutes()), minutes, minutes > 1 ? "s" : ""), retryAfter);
        }
    }

    /** Nombre d'utilisateurs suivis (tests). */
    int trackedUsers() {
        return calls.size();
    }
}
