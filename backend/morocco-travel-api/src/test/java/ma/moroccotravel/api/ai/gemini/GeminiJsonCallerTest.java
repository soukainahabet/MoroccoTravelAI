package ma.moroccotravel.api.ai.gemini;

import com.google.genai.errors.ClientException;
import com.google.genai.errors.GenAiIOException;
import com.google.genai.errors.ServerException;
import com.google.genai.types.BlockedReason;
import com.google.genai.types.FinishReason;
import com.google.genai.types.GenerateContentConfig;
import com.google.genai.types.GenerateContentResponse;
import com.google.genai.types.GenerateContentResponsePromptFeedback;
import com.google.genai.types.Part;
import ma.moroccotravel.api.ai.AiDraftPlan;
import ma.moroccotravel.api.exception.ExternalServiceException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.io.IOException;
import java.net.SocketTimeoutException;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Appel Gemini structuré : requête construite sans réseau, erreurs du SDK converties en 503 français, réponses vérifiées. */
class GeminiJsonCallerTest {

    private static final String FEATURE = "L'assistant IA";
    private static final String PLAN_JSON = """
            {"status":"PLAN","questions":[],"summary":"Deux jours à Fès","rationale":"Rythme doux",
             "days":[{"dayNumber":1,"title":"Médina","steps":[{"listingId":10,"startTime":"09:00",
             "durationMinutes":120,"mealType":"NONE","note":"Visite","extra":"ignoré"}]}]}
            """;

    private final FakeGeminiGateway gateway = new FakeGeminiGateway();
    private final GeminiJsonCaller caller = new GeminiJsonCaller(gateway, FakeGeminiGateway.properties());

    private AiDraftPlan call() {
        return caller.call(FEATURE, "text-model", "Instructions", List.of(Part.fromText("Demande")), AiDraftPlan.class, 4096);
    }

    @Test
    void request_carriesSystemPrompt_jsonSchema_andTokenLimit() {
        gateway.answering(PLAN_JSON);

        call();

        GenerateContentConfig config = gateway.config;
        assertThat(gateway.model).isEqualTo("text-model");
        assertThat(config.responseMimeType()).contains("application/json");
        assertThat(config.maxOutputTokens()).contains(4096);
        assertThat(config.systemInstruction().orElseThrow().text()).isEqualTo("Instructions");
        assertThat(((Map<?, ?>) config.responseJsonSchema().orElseThrow()).get("type")).isEqualTo("object");
        assertThat(config.thinkingConfig()).isEmpty();
        assertThat(gateway.contents.getFirst().role()).contains("user");
        assertThat(gateway.userParts().getFirst().text()).contains("Demande");
    }

    @Test
    void thinkingLevel_isSentOnlyWhenConfigured() {
        GeminiJsonCaller withThinking = new GeminiJsonCaller(gateway, FakeGeminiGateway.properties("low"));

        GenerateContentConfig config = withThinking.config("s", AiDraftPlan.class, 2048);

        assertThat(config.thinkingConfig().orElseThrow().thinkingLevel().orElseThrow().toString()).isEqualToIgnoringCase("LOW");
    }

    @Test
    void validJson_isParsed_unknownFieldsIgnored() {
        gateway.answering(PLAN_JSON);

        AiDraftPlan plan = call();

        assertThat(plan.status()).isEqualTo("PLAN");
        assertThat(plan.days()).singleElement().satisfies(day -> {
            assertThat(day.title()).isEqualTo("Médina");
            assertThat(day.steps()).singleElement().satisfies(step -> assertThat(step.listingId()).isEqualTo(10L));
        });
    }

    @Test
    void markdownFence_andThoughtParts_areIgnored() {
        gateway.answering(FakeGeminiGateway.reply(FinishReason.Known.STOP,
                Part.builder().text("réflexion interne").thought(true).build(),
                Part.fromText("```json\n" + PLAN_JSON + "\n```")));

        assertThat(call().summary()).isEqualTo("Deux jours à Fès");
    }

    @Test
    void invalidJson_isA503_unreadable() {
        gateway.answering("pas du JSON");

        assertThatThrownBy(this::call).isInstanceOf(ExternalServiceException.class).hasMessageContaining("illisible");
    }

    @Test
    void emptyResponse_isA503() {
        gateway.answering(GenerateContentResponse.builder().build());

        assertThatThrownBy(this::call).isInstanceOf(ExternalServiceException.class).hasMessageContaining("aucune réponse");
    }

    @Test
    void blankText_isA503() {
        gateway.answering("   ");

        assertThatThrownBy(this::call).isInstanceOf(ExternalServiceException.class).hasMessageContaining("aucune réponse");
    }

    @Test
    void truncatedResponse_isA503() {
        gateway.answering(FakeGeminiGateway.reply(FinishReason.Known.MAX_TOKENS, Part.fromText("{\"status\":")));

        assertThatThrownBy(this::call).isInstanceOf(ExternalServiceException.class).hasMessageContaining("tronquée");
    }

    @ParameterizedTest
    @EnumSource(value = FinishReason.Known.class, names = {"SAFETY", "PROHIBITED_CONTENT", "RECITATION", "IMAGE_SAFETY"})
    void refusedResponse_isA503(FinishReason.Known reason) {
        gateway.answering(FakeGeminiGateway.reply(reason, Part.fromText(PLAN_JSON)));

        assertThatThrownBy(this::call).isInstanceOf(ExternalServiceException.class).hasMessageContaining("refusé");
    }

    @Test
    void blockedPrompt_isA503() {
        gateway.answering(GenerateContentResponse.builder()
                .promptFeedback(GenerateContentResponsePromptFeedback.builder().blockReason(BlockedReason.Known.SAFETY))
                .build());

        assertThatThrownBy(this::call).isInstanceOf(ExternalServiceException.class).hasMessageContaining("refusé");
    }

    @Test
    void unconfiguredGateway_isA503_withoutCall() {
        GeminiJsonCaller unconfigured = new GeminiJsonCaller(GeminiGateway.unconfigured(), FakeGeminiGateway.properties());

        assertThat(unconfigured.isConfigured()).isFalse();
        assertThatThrownBy(() -> unconfigured.call(FEATURE, "m", "s", List.of(), AiDraftPlan.class, 2048))
                .isInstanceOf(ExternalServiceException.class)
                .hasMessageContaining("GEMINI_API_KEY");
    }

    // ---------- Conversion des erreurs ----------

    private String messageFor(RuntimeException error) {
        gateway.failing(error);
        try {
            call();
        } catch (ExternalServiceException e) {
            return e.getMessage();
        }
        throw new AssertionError("ExternalServiceException attendue");
    }

    @Test
    void rejectedKey_isReportedAsMisconfiguration() {
        assertThat(messageFor(new ClientException(401, "UNAUTHENTICATED", "denied"))).contains("clé d'API Gemini refusée");
        assertThat(messageFor(new ClientException(403, "PERMISSION_DENIED", "denied"))).contains("clé d'API Gemini refusée");
        assertThat(messageFor(new ClientException(400, "INVALID_ARGUMENT", "API key not valid. Please pass a valid API key.")))
                .contains("clé d'API Gemini refusée");
    }

    @Test
    void quotaExceeded_isReportedAsSaturation() {
        assertThat(messageFor(new ClientException(429, "RESOURCE_EXHAUSTED", "quota"))).contains("quota Gemini atteint");
    }

    @Test
    void unknownModel_isReportedAsMisconfiguration() {
        assertThat(messageFor(new ClientException(404, "NOT_FOUND", "model"))).contains("modèle Gemini introuvable");
    }

    @Test
    void otherClientError_isReportedWithItsCode() {
        assertThat(messageFor(new ClientException(400, "INVALID_ARGUMENT", "bad schema"))).contains("erreur 400");
    }

    @Test
    void serverErrors_andTimeouts_areReported() {
        assertThat(messageFor(new ServerException(500, "INTERNAL", "boom"))).contains("indisponible");
        assertThat(messageFor(new ServerException(503, "UNAVAILABLE", "overloaded"))).contains("indisponible");
        assertThat(messageFor(new ServerException(504, "DEADLINE_EXCEEDED", "slow"))).contains("pas répondu à temps");
        assertThat(messageFor(new GenAiIOException("timeout", new SocketTimeoutException("read timed out"))))
                .contains("pas répondu à temps");
    }

    @Test
    void networkError_isReportedAsUnreachable() {
        assertThat(messageFor(new GenAiIOException("io", new IOException("connection refused")))).contains("injoignable");
        assertThat(messageFor(new IllegalStateException("unexpected"))).contains("injoignable");
    }

    @Test
    void providerMessage_isNeverReturnedToClient() {
        assertThat(messageFor(new ServerException(500, "INTERNAL", "secret internal detail"))).doesNotContain("secret");
    }
}
