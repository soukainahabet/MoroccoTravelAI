package ma.moroccotravel.api.ai.gemini;

import com.google.genai.Client;
import com.google.genai.types.Content;
import com.google.genai.types.GenerateContentConfig;
import com.google.genai.types.GenerateContentResponse;
import com.google.genai.types.HttpOptions;
import com.google.genai.types.HttpRetryOptions;

import java.util.List;

/**
 * Passerelle réelle : client officiel Google Gen AI (API Gemini Developer, pas Vertex AI). La clé est passée
 * explicitement (jamais lue implicitement par le SDK dans l'environnement), le délai est borné et seules les erreurs
 * serveur transitoires sont retentées (jamais un 429 : le quota gratuit serait consommé pour rien).
 */
public class SdkGeminiGateway implements GeminiGateway, AutoCloseable {

    private final Client client;

    public SdkGeminiGateway(GeminiProperties properties) {
        if (!properties.configured()) {
            throw new IllegalStateException("Gemini n'est pas configuré");
        }
        HttpOptions httpOptions = HttpOptions.builder()
                .timeout(Math.toIntExact(properties.timeout().toMillis()))
                .retryOptions(HttpRetryOptions.builder().attempts(2).httpStatusCodes(500, 502, 503, 504))
                .build();
        this.client = Client.builder()
                .apiKey(properties.apiKey())
                .vertexAI(false)
                .httpOptions(httpOptions)
                .build();
    }

    @Override
    public boolean isConfigured() {
        return true;
    }

    @Override
    public GenerateContentResponse generateContent(String model, List<Content> contents, GenerateContentConfig config) {
        return client.models.generateContent(model, contents, config);
    }

    @Override
    public void close() {
        client.close();
    }
}
