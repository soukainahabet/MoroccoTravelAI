package ma.moroccotravel.api.ai.gemini;

import com.google.genai.types.Part;
import ma.moroccotravel.api.ai.AiDraftPlan;
import ma.moroccotravel.api.ai.TravelPlanGenerator;

import java.util.List;

/**
 * Fournisseur Gemini du planificateur ({@code app.ai.provider=gemini}). Mêmes instructions système et même schéma
 * ({@link AiDraftPlan}) que Claude ; la réponse est ensuite vérifiée par {@code AssistantService} exactement comme
 * celle de Claude (catalogue, dates, budget). Aucun repli automatique vers un autre fournisseur.
 */
public class GeminiTravelPlanGenerator implements TravelPlanGenerator {

    static final String FEATURE = "L'assistant IA";

    private final GeminiJsonCaller caller;
    private final GeminiProperties properties;

    public GeminiTravelPlanGenerator(GeminiJsonCaller caller, GeminiProperties properties) {
        this.caller = caller;
        this.properties = properties;
    }

    @Override
    public String providerName() {
        return "Google Gemini";
    }

    @Override
    public String model() {
        return properties.textModel();
    }

    @Override
    public boolean isConfigured() {
        return caller.isConfigured();
    }

    @Override
    public String apiKeyVariable() {
        return "GEMINI_API_KEY";
    }

    @Override
    public AiDraftPlan generate(String systemPrompt, String userPrompt) {
        return caller.call(FEATURE, properties.textModel(), systemPrompt, List.of(Part.fromText(userPrompt)),
                AiDraftPlan.class, properties.maxOutputTokens());
    }
}
