package ma.moroccotravel.api.ai.gemini;

import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Configuration Gemini : clé jamais affichée, valeurs validées au démarrage, passerelle sans clé = pas de réseau. */
class GeminiPropertiesTest {

    private static GeminiProperties properties(boolean enabled, String key) {
        return new GeminiProperties(enabled, key, "m1", "m2", "m3", Duration.ofSeconds(30), 4096, "");
    }

    @Test
    void configured_onlyWhenEnabledWithKey() {
        assertThat(properties(true, "placeholder").configured()).isTrue();
        assertThat(properties(true, "").configured()).isFalse();
        assertThat(properties(true, "  ").configured()).isFalse();
        assertThat(properties(false, "placeholder").configured()).isFalse();
    }

    @Test
    void toString_neverPrintsTheKey() {
        assertThat(properties(true, "secret-value").toString()).doesNotContain("secret-value").contains("<masquée>");
        assertThat(properties(true, "").toString()).contains("<absente>");
    }

    @Test
    void invalidValues_areRejected() {
        assertThatThrownBy(() -> new GeminiProperties(true, "", " ", "m", "m", Duration.ofSeconds(30), 4096, ""))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new GeminiProperties(true, "", "m", "m", "m", Duration.ZERO, 4096, ""))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new GeminiProperties(true, "", "m", "m", "m", Duration.ofSeconds(30), 100, ""))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new GeminiProperties(true, "", "m", "m", "m", Duration.ofSeconds(30), 4096, "extreme"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void thinkingLevel_isNormalized() {
        assertThat(new GeminiProperties(true, "", "m", "m", "m", Duration.ofSeconds(30), 4096, " LOW ").thinkingLevel())
                .isEqualTo("low");
        assertThat(new GeminiProperties(true, "", "m", "m", "m", Duration.ofSeconds(30), 4096, null).thinkingLevel())
                .isEmpty();
    }

    @Test
    void config_withoutKey_createsNoClient_andRefusesCalls() {
        GeminiGateway gateway = new GeminiConfig().geminiGateway(properties(true, ""));

        assertThat(gateway).isNotInstanceOf(SdkGeminiGateway.class);
        assertThat(gateway.isConfigured()).isFalse();
        assertThatThrownBy(() -> gateway.generateContent("m", java.util.List.of(), null))
                .isInstanceOf(ma.moroccotravel.api.exception.ExternalServiceException.class)
                .hasMessageContaining("GEMINI_API_KEY");
    }

    @Test
    void config_withKey_buildsSdkClient_withoutAnyNetworkCall() {
        GeminiGateway gateway = new GeminiConfig().geminiGateway(properties(true, "placeholder"));

        assertThat(gateway).isInstanceOf(SdkGeminiGateway.class);
        assertThat(gateway.isConfigured()).isTrue();
        ((SdkGeminiGateway) gateway).close();
    }

    @Test
    void config_disabled_createsNoClient_evenWithKey() {
        assertThat(new GeminiConfig().geminiGateway(properties(false, "placeholder")).isConfigured()).isFalse();
    }
}
