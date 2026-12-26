package ma.moroccotravel.api.ai.gemini;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;
import java.util.Set;

/**
 * Paramètres du fournisseur Google Gemini ({@code app.gemini.*}). La clé d'API n'est lue que côté serveur (variable
 * d'environnement GEMINI_API_KEY, transmise explicitement au SDK) ; elle n'est jamais renvoyée au client ni journalisée.
 * Les modèles sont configurables (leurs noms et leur gratuité évoluent) : vérifier le Free Tier dans Google AI Studio.
 *
 * @param enabled          false : aucun appel à Gemini (assistant, reconnaissance de monuments, sentiment)
 * @param apiKey           clé du fournisseur ; vide : Gemini « non configuré » (503 explicite, sentiment ignoré)
 * @param textModel        modèle du planificateur de voyage (si {@code app.ai.provider=gemini})
 * @param visionModel      modèle multimodal de reconnaissance de monuments
 * @param sentimentModel   modèle d'analyse de sentiment des avis
 * @param timeout          délai maximal d'une requête au fournisseur
 * @param maxOutputTokens  plafond de jetons de la réponse du planificateur
 * @param thinkingLevel    niveau de réflexion (minimal, low, medium, high) ; vide : valeur par défaut du modèle
 */
@ConfigurationProperties("app.gemini")
public record GeminiProperties(
        @DefaultValue("true") boolean enabled,
        @DefaultValue("") String apiKey,
        @DefaultValue("gemini-3.8-flash") String textModel,
        @DefaultValue("gemini-3.8-flash") String visionModel,
        @DefaultValue("gemini-3.8-flash") String sentimentModel,
        @DefaultValue("90s") Duration timeout,
        @DefaultValue("16000") int maxOutputTokens,
        @DefaultValue("") String thinkingLevel
) {

    static final Set<String> THINKING_LEVELS = Set.of("minimal", "low", "medium", "high");

    public GeminiProperties {
        requireModel(textModel, "app.gemini.text-model");
        requireModel(visionModel, "app.gemini.vision-model");
        requireModel(sentimentModel, "app.gemini.sentiment-model");
        if (timeout == null || timeout.compareTo(Duration.ofSeconds(1)) < 0 || timeout.compareTo(Duration.ofMinutes(10)) > 0) {
            throw new IllegalArgumentException("app.gemini.timeout doit être comprise entre 1 seconde et 10 minutes");
        }
        if (maxOutputTokens < 1024) {
            throw new IllegalArgumentException("app.gemini.max-output-tokens doit être au moins 1024");
        }
        thinkingLevel = thinkingLevel == null ? "" : thinkingLevel.trim().toLowerCase();
        if (!thinkingLevel.isEmpty() && !THINKING_LEVELS.contains(thinkingLevel)) {
            throw new IllegalArgumentException("app.gemini.thinking-level doit valoir minimal, low, medium, high ou rester vide");
        }
    }

    private static void requireModel(String model, String property) {
        if (model == null || model.isBlank()) {
            throw new IllegalArgumentException(property + " ne doit pas être vide");
        }
    }

    /** Vrai si Gemini est activé et qu'une clé est fournie (sans jamais exposer la clé). */
    public boolean configured() {
        return enabled && apiKey != null && !apiKey.isBlank();
    }

    @Override
    public String toString() {
        return "GeminiProperties[enabled=" + enabled + ", apiKey=" + (apiKey == null || apiKey.isBlank() ? "<absente>" : "<masquée>")
                + ", textModel=" + textModel + ", visionModel=" + visionModel + ", sentimentModel=" + sentimentModel
                + ", timeout=" + timeout + ", maxOutputTokens=" + maxOutputTokens + ", thinkingLevel=" + thinkingLevel + "]";
    }
}
