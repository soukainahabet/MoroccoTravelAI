package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.AssistantRateLimitProperties;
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
 * Quota de générations IA par utilisateur, sur une fenêtre glissante. Ne garde que l'id de l'utilisateur et l'heure
 * de ses derniers appels, en mémoire ; les entrées expirées sont purgées. Limites assumées : compteur propre à chaque
 * instance de l'API (avec N instances derrière un répartiteur, jusqu'à N × la limite) et remis à zéro au redémarrage ;
 * un quota partagé demanderait un stockage commun (base, Redis).
 */
@Component
public class AssistantRateLimiter {

    /** Taille au-delà de laquelle les utilisateurs sans appel récent sont purgés. */
    private static final int SWEEP_THRESHOLD = 1_000;

    private final AssistantRateLimitProperties properties;
    private final Clock clock;
    private final Map<Long, Deque<Instant>> calls = new ConcurrentHashMap<>();

    public AssistantRateLimiter(AssistantRateLimitProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    /**
     * Compte un appel de l'utilisateur, ou le refuse (429) si son quota est atteint ; un appel refusé n'est pas compté.
     */
    public void acquire(Long userId) {
        if (!properties.enabled()) {
            return;
        }
        Instant now = clock.instant();
        Instant windowStart = now.minus(properties.window());
        Instant[] oldest = new Instant[1];
        calls.compute(userId, (id, history) -> {
            Deque<Instant> recent = history == null ? new ArrayDeque<>() : history;
            while (!recent.isEmpty() && !recent.peekFirst().isAfter(windowStart)) {
                recent.pollFirst();
            }
            if (recent.size() >= properties.maxRequests()) {
                oldest[0] = recent.peekFirst();
            } else {
                recent.addLast(now);
            }
            return recent;
        });
        if (calls.size() > SWEEP_THRESHOLD) {
            sweep(windowStart);
        }
        if (oldest[0] != null) {
            Duration wait = Duration.between(now, oldest[0].plus(properties.window()));
            Duration retryAfter = wait.compareTo(Duration.ofSeconds(1)) < 0 ? Duration.ofSeconds(1) : wait;
            long minutes = Math.max(1, (retryAfter.toSeconds() + 59) / 60);
            throw new RateLimitExceededException(("Limite atteinte : %d générations de programme au plus par %s. "
                    + "Réessayez dans %d minute%s.").formatted(properties.maxRequests(), window(),
                    minutes, minutes > 1 ? "s" : ""), retryAfter);
        }
    }

    private void sweep(Instant windowStart) {
        // computeIfPresent : même verrou que acquire, la file d'un utilisateur n'est jamais lue pendant sa modification.
        for (Long userId : calls.keySet()) {
            calls.computeIfPresent(userId, (id, history) ->
                    history.isEmpty() || !history.peekLast().isAfter(windowStart) ? null : history);
        }
    }

    private String window() {
        Duration window = properties.window();
        if (window.toHours() >= 1 && window.toMinutesPart() == 0 && window.toSecondsPart() == 0) {
            return window.toHours() == 1 ? "heure" : "période de " + window.toHours() + " heures";
        }
        return "période de " + Math.max(1, window.toMinutes()) + " minutes";
    }

    /** Nombre d'utilisateurs suivis (tests). */
    int trackedUsers() {
        return calls.size();
    }
}
