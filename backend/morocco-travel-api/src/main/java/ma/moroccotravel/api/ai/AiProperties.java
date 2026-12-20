package ma.moroccotravel.api.ai;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;
import java.util.Set;

/**
 * Paramètres de l'assistant de voyage IA ({@code app.ai.*}). La clé d'API n'est lue que côté serveur
 * (variable d'environnement ANTHROPIC_API_KEY) ; elle n'est jamais renvoyée au client ni journalisée.
 *
 * @param enabled         false : l'assistant répond 503 sans appeler le fournisseur
 * @param apiKey          clé du fournisseur ; vide : assistant « non configuré » (503 explicite)
 * @param model           identifiant du modèle Claude
 * @param effort          effort de raisonnement (low, medium, high, xhigh, max)
 * @param maxTokens       plafond de jetons de la réponse
 * @param timeout         délai maximal d'une requête au fournisseur
 * @param maxCatalogItems nombre maximal de services du catalogue transmis au modèle
 */
@ConfigurationProperties("app.ai")
public record AiProperties(
        @DefaultValue("true") boolean enabled,
        @DefaultValue("") String apiKey,
        @DefaultValue("claude-opus-5-5") String model,
        @DefaultValue("medium") String effort,
        @DefaultValue("16000") long maxTokens,
        @DefaultValue("120s") Duration timeout,
        @DefaultValue("150") int maxCatalogItems
) {

    private static final Set<String> EFFORTS = Set.of("low", "medium", "high", "xhigh", "max");

    public AiProperties {
        if (model == null || model.isBlank()) {
            throw new IllegalArgumentException("app.ai.model ne doit pas être vide");
        }
        if (!EFFORTS.contains(effort)) {
            throw new IllegalArgumentException("app.ai.effort doit valoir low, medium, high, xhigh ou max");
        }
        if (maxTokens < 1024) {
            throw new IllegalArgumentException("app.ai.max-tokens doit être au moins 1024");
        }
        if (maxCatalogItems < 1 || maxCatalogItems > 500) {
            throw new IllegalArgumentException("app.ai.max-catalog-items doit être compris entre 1 et 500");
        }
    }

    /** Vrai si l'assistant est activé et qu'une clé est fournie (sans jamais exposer la clé). */
    public boolean configured() {
        return enabled && apiKey != null && !apiKey.isBlank();
    }

    @Override
    public String toString() {
        return "AiProperties[enabled=" + enabled + ", apiKey=" + (apiKey == null || apiKey.isBlank() ? "<absente>" : "<masquée>")
                + ", model=" + model + ", effort=" + effort + ", maxTokens=" + maxTokens + ", timeout=" + timeout
                + ", maxCatalogItems=" + maxCatalogItems + "]";
    }
}
