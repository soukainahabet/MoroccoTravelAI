package ma.moroccotravel.api.ai;

import ma.moroccotravel.api.ai.gemini.GeminiGateway;
import ma.moroccotravel.api.ai.gemini.GeminiJsonCaller;
import ma.moroccotravel.api.ai.gemini.GeminiProperties;
import ma.moroccotravel.api.ai.gemini.GeminiTravelPlanGenerator;
import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Choix du fournisseur de l'assistant : Claude par défaut, Gemini sur demande, aucune autre valeur acceptée. */
class AiConfigTest {

    private final AiProperties claude = new AiProperties(true, "", "claude-opus-5-5", "medium", 16000,
            Duration.ofSeconds(120), 150);
    private final GeminiProperties gemini = new GeminiProperties(true, "", "gemini-text", "gemini-vision",
            "gemini-sentiment", Duration.ofSeconds(30), 4096, "");
    private final GeminiJsonCaller caller = new GeminiJsonCaller(GeminiGateway.unconfigured(), gemini);

    private TravelPlanGenerator generator(String provider) {
        return new AiConfig().travelPlanGenerator(provider, claude, caller, gemini);
    }

    @Test
    void claude_isTheDefault() {
        assertThat(generator("claude")).isInstanceOf(ClaudeTravelPlanGenerator.class);
        assertThat(generator("")).isInstanceOf(ClaudeTravelPlanGenerator.class);
        assertThat(generator(null)).isInstanceOf(ClaudeTravelPlanGenerator.class);
        assertThat(generator("claude").apiKeyVariable()).isEqualTo("ANTHROPIC_API_KEY");
    }

    @Test
    void gemini_isSelectable_caseInsensitive() {
        TravelPlanGenerator generator = generator(" Gemini ");

        assertThat(generator).isInstanceOf(GeminiTravelPlanGenerator.class);
        assertThat(generator.model()).isEqualTo("gemini-text");
        assertThat(generator.isConfigured()).isFalse();
        assertThat(generator.apiKeyVariable()).isEqualTo("GEMINI_API_KEY");
    }

    @Test
    void unknownProvider_failsAtStartup() {
        assertThatThrownBy(() -> generator("openai"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("claude ou gemini");
    }
}
