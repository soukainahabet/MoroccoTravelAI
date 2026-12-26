package ma.moroccotravel.api.ai;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

/**
 * Reconnaissance de monuments ({@code app.vision.*}). La taille maximale d'une image (5 Mo) est fixée dans
 * {@code LandmarkRecognitionService} et dans {@code spring.servlet.multipart.*}.
 *
 * @param minConfidence          confiance minimale pour répondre RECOGNIZED (sinon UNKNOWN)
 * @param rateLimitEnabled       false : aucun quota (déconseillé)
 * @param rateLimitMaxRequests   analyses acceptées par utilisateur et par fenêtre
 * @param rateLimitWindow        durée de la fenêtre glissante
 */
@ConfigurationProperties("app.vision")
public record VisionProperties(
        @DefaultValue("0.6") double minConfidence,
        @DefaultValue("true") boolean rateLimitEnabled,
        @DefaultValue("20") int rateLimitMaxRequests,
        @DefaultValue("1h") Duration rateLimitWindow
) {

    public VisionProperties {
        if (minConfidence < 0 || minConfidence > 1) {
            throw new IllegalArgumentException("app.vision.min-confidence doit être comprise entre 0 et 1");
        }
        if (rateLimitMaxRequests < 1 || rateLimitMaxRequests > 1000) {
            throw new IllegalArgumentException("app.vision.rate-limit-max-requests doit être compris entre 1 et 1000");
        }
        if (rateLimitWindow == null || rateLimitWindow.compareTo(Duration.ofMinutes(1)) < 0
                || rateLimitWindow.compareTo(Duration.ofDays(1)) > 0) {
            throw new IllegalArgumentException("app.vision.rate-limit-window doit être comprise entre 1 minute et 1 jour");
        }
    }
}
