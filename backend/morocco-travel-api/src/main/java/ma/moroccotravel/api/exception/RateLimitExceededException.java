package ma.moroccotravel.api.exception;

import java.time.Duration;

/** Trop d'appels à une opération coûteuse (génération IA) : traduit en 429 avec un en-tête Retry-After. */
public class RateLimitExceededException extends BusinessException {

    private final Duration retryAfter;

    public RateLimitExceededException(String message, Duration retryAfter) {
        super(message);
        this.retryAfter = retryAfter;
    }

    /** Délai avant le prochain appel accepté (au moins une seconde). */
    public Duration getRetryAfter() {
        return retryAfter;
    }
}
