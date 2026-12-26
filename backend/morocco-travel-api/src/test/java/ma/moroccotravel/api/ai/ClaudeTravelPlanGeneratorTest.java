package ma.moroccotravel.api.ai;

import ma.moroccotravel.api.exception.ExternalServiceException;
import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Sans clé, aucun client n'est créé et aucune réponse n'est simulée : 503 explicite. */
class ClaudeTravelPlanGeneratorTest {

    private static AiProperties properties(boolean enabled, String key) {
        return new AiProperties(enabled, key, "claude-opus-5-5", "medium", 16000, Duration.ofSeconds(120), 150);
    }

    @Test
    void withoutKey_isNotConfigured_andRefusesToGenerate() {
        ClaudeTravelPlanGenerator generator = new ClaudeTravelPlanGenerator(properties(true, ""));

        assertThat(generator.isConfigured()).isFalse();
        assertThat(generator.model()).isEqualTo("claude-opus-5-5");
        assertThatThrownBy(() -> generator.generate("system", "user"))
                .isInstanceOf(ExternalServiceException.class)
                .hasMessageContaining("ANTHROPIC_API_KEY");
    }

    @Test
    void disabled_isNotConfigured_evenWithKey() {
        ClaudeTravelPlanGenerator generator = new ClaudeTravelPlanGenerator(properties(false, "placeholder"));

        assertThat(generator.isConfigured()).isFalse();
    }

    @Test
    void properties_neverPrintTheKey_andValidateValues() {
        assertThat(properties(true, "secret-value").toString()).doesNotContain("secret-value").contains("<masquée>");
        assertThatThrownBy(() -> new AiProperties(true, "", "claude-opus-5-5", "extreme", 16000, Duration.ofSeconds(1), 150))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new AiProperties(true, "", " ", "medium", 16000, Duration.ofSeconds(1), 150))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void requestParams_buildWithValidOutputSchema_withoutNetwork() {
        ClaudeTravelPlanGenerator generator = new ClaudeTravelPlanGenerator(properties(true, ""));

        var params = generator.buildParams("system", "user");

        assertThat(params.rawParams().model().asString()).isEqualTo("claude-opus-5-5");
        assertThat(params.rawParams().maxTokens()).isEqualTo(16000L);
        assertThat(params.rawParams().outputConfig()).isPresent();
    }
}
