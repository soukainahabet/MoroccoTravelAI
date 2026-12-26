package ma.moroccotravel.api.ai.gemini;

import com.google.genai.types.Content;
import com.google.genai.types.GenerateContentConfig;
import com.google.genai.types.GenerateContentResponse;
import ma.moroccotravel.api.exception.ExternalServiceException;

import java.util.List;

/**
 * Point d'accès unique à l'API Gemini (un seul client HTTP partagé). Séparé du SDK pour que les tests n'appellent
 * jamais le réseau : ils fournissent leur propre passerelle.
 */
public interface GeminiGateway {

    /** Message d'un appel sans clé ou avec Gemini désactivé. */
    String NOT_CONFIGURED = "Google Gemini n'est pas configuré sur le serveur "
            + "(variable d'environnement GEMINI_API_KEY absente ou Gemini désactivé).";

    /** Vrai si Gemini est activé et qu'une clé est fournie. */
    boolean isConfigured();

    /** Appel {@code models.generateContent} ; les exceptions du SDK sont converties par {@link GeminiJsonCaller}. */
    GenerateContentResponse generateContent(String model, List<Content> contents, GenerateContentConfig config);

    /** Passerelle sans client : tout appel lève une {@link ExternalServiceException} explicite (503). */
    static GeminiGateway unconfigured() {
        return new GeminiGateway() {
            @Override
            public boolean isConfigured() {
                return false;
            }

            @Override
            public GenerateContentResponse generateContent(String model, List<Content> contents,
                                                           GenerateContentConfig config) {
                throw new ExternalServiceException(NOT_CONFIGURED);
            }
        };
    }
}
