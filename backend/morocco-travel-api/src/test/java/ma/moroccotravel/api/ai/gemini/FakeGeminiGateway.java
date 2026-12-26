package ma.moroccotravel.api.ai.gemini;

import com.google.genai.types.Candidate;
import com.google.genai.types.Content;
import com.google.genai.types.FinishReason;
import com.google.genai.types.GenerateContentConfig;
import com.google.genai.types.GenerateContentResponse;
import com.google.genai.types.Part;

import java.time.Duration;
import java.util.List;
import java.util.function.Supplier;

/** Passerelle Gemini de test : aucun appel réseau ; mémorise la dernière requête et renvoie une réponse préparée. */
final class FakeGeminiGateway implements GeminiGateway {

    String model;
    List<Content> contents;
    GenerateContentConfig config;
    int calls;
    private Supplier<GenerateContentResponse> answer = () -> reply("{}");

    static GeminiProperties properties() {
        return properties("");
    }

    static GeminiProperties properties(String thinkingLevel) {
        return new GeminiProperties(true, "placeholder", "text-model", "vision-model", "sentiment-model",
                Duration.ofSeconds(30), 4096, thinkingLevel);
    }

    /** Réponse normale (fin STOP) contenant ce texte. */
    static GenerateContentResponse reply(String text) {
        return reply(FinishReason.Known.STOP, Part.fromText(text));
    }

    static GenerateContentResponse reply(FinishReason.Known finish, Part... parts) {
        return GenerateContentResponse.builder()
                .candidates(Candidate.builder().content(Content.fromParts(parts)).finishReason(finish))
                .build();
    }

    FakeGeminiGateway answering(String json) {
        this.answer = () -> reply(json);
        return this;
    }

    FakeGeminiGateway answering(GenerateContentResponse response) {
        this.answer = () -> response;
        return this;
    }

    FakeGeminiGateway failing(RuntimeException exception) {
        this.answer = () -> {
            throw exception;
        };
        return this;
    }

    @Override
    public boolean isConfigured() {
        return true;
    }

    @Override
    public GenerateContentResponse generateContent(String model, List<Content> contents, GenerateContentConfig config) {
        this.calls++;
        this.model = model;
        this.contents = contents;
        this.config = config;
        return answer.get();
    }

    /** Parties de la (seule) demande utilisateur envoyée. */
    List<Part> userParts() {
        return contents.getFirst().parts().orElseThrow();
    }
}
