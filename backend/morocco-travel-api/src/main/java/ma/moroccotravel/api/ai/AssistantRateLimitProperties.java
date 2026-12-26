package ma.moroccotravel.api.ai;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

/**
 * Quota de générations de programme par utilisateur ({@code app.ai.rate-limit.*}) : au plus {@code maxRequests}
 * appels à {@code POST /api/assistant/plan} sur une fenêtre glissante {@code window}. Compté en mémoire, par instance
 * de l'API (voir {@code AssistantRateLimiter}).
 *
 * @param enabled     false : aucun quota (déconseillé : chaque génération est facturée par le fournisseur)
 * @param maxRequests appels acceptés par utilisateur et par fenêtre
 * @param window      durée de la fenêtre glissante
 */
@ConfigurationProperties("app.ai.rate-limit")
public record AssistantRateLimitProperties(
        @DefaultValue("true") boolean enabled,
        @DefaultValue("10") int maxRequests,
        @DefaultValue("1h") Duration window
) {

    public AssistantRateLimitProperties {
        if (maxRequests < 1 || maxRequests > 1000) {
            throw new IllegalArgumentException("app.ai.rate-limit.max-requests doit être compris entre 1 et 1000");
        }
        if (window == null || window.isNegative() || window.compareTo(Duration.ofMinutes(1)) < 0
                || window.compareTo(Duration.ofDays(1)) > 0) {
            throw new IllegalArgumentException("app.ai.rate-limit.window doit être comprise entre 1 minute et 1 jour");
        }
    }
}
