package ma.moroccotravel.api.ai.gemini;

import com.google.genai.errors.ApiException;
import com.google.genai.errors.ClientException;
import com.google.genai.types.Candidate;
import com.google.genai.types.Content;
import com.google.genai.types.FinishReason;
import com.google.genai.types.GenerateContentConfig;
import com.google.genai.types.GenerateContentResponse;
import com.google.genai.types.Part;
import com.google.genai.types.ThinkingConfig;
import ma.moroccotravel.api.exception.ExternalServiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import java.io.InterruptedIOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Appel Gemini à sortie JSON structurée, commun au planificateur, à la reconnaissance de monuments et à l'analyse de
 * sentiment : construit la requête (instructions système, schéma dérivé du record attendu), convertit toute erreur du
 * SDK en {@link ExternalServiceException} (503, message français, aucune réponse simulée), refuse une réponse bloquée,
 * tronquée ou illisible. Ni la clé, ni le contenu envoyé, ni le message brut du fournisseur ne sont journalisés.
 */
public class GeminiJsonCaller {

    private static final Logger log = LoggerFactory.getLogger(GeminiJsonCaller.class);

    /** Fins de réponse traitées comme un refus (sécurité, contenu interdit, récitation). */
    private static final Set<FinishReason.Known> REFUSALS = Set.of(FinishReason.Known.SAFETY,
            FinishReason.Known.RECITATION, FinishReason.Known.BLOCKLIST, FinishReason.Known.PROHIBITED_CONTENT,
            FinishReason.Known.SPII, FinishReason.Known.IMAGE_SAFETY, FinishReason.Known.IMAGE_PROHIBITED_CONTENT,
            FinishReason.Known.LANGUAGE, FinishReason.Known.MODEL_ARMOR);

    private final GeminiGateway gateway;
    private final GeminiProperties properties;
    private final JsonMapper mapper = JsonMapper.builder()
            .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .disable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
            .build();
    private final Map<Class<?>, Map<String, Object>> schemas = new ConcurrentHashMap<>();

    public GeminiJsonCaller(GeminiGateway gateway, GeminiProperties properties) {
        this.gateway = gateway;
        this.properties = properties;
    }

    public boolean isConfigured() {
        return gateway.isConfigured();
    }

    /**
     * @param feature         sujet des messages d'erreur, ex. « L'assistant IA »
     * @param userParts       contenu de la demande (texte, image)
     * @param type            record attendu (son schéma JSON est envoyé au modèle)
     * @throws ExternalServiceException fournisseur non configuré, indisponible, saturé, refus ou réponse invalide
     */
    public <T> T call(String feature, String model, String systemPrompt, List<Part> userParts, Class<T> type,
                      int maxOutputTokens) {
        if (!gateway.isConfigured()) {
            throw new ExternalServiceException(GeminiGateway.NOT_CONFIGURED);
        }
        GenerateContentConfig config = config(systemPrompt, type, maxOutputTokens);
        List<Content> contents = List.of(Content.builder().role("user").parts(userParts).build());
        GenerateContentResponse response;
        try {
            response = gateway.generateContent(model, contents, config);
        } catch (ExternalServiceException e) {
            throw e;
        } catch (RuntimeException e) {
            throw translate(feature, e);
        }
        return parse(feature, text(feature, response), type);
    }

    /** Requête : instructions système, sortie JSON imposée par le schéma, plafond de jetons, réflexion éventuelle. */
    GenerateContentConfig config(String systemPrompt, Class<?> type, int maxOutputTokens) {
        GenerateContentConfig.Builder builder = GenerateContentConfig.builder()
                .systemInstruction(Content.fromParts(Part.fromText(systemPrompt)))
                .responseMimeType("application/json")
                .responseJsonSchema(schemas.computeIfAbsent(type, JsonSchemas::of))
                .maxOutputTokens(maxOutputTokens);
        if (!properties.thinkingLevel().isEmpty()) {
            builder.thinkingConfig(ThinkingConfig.builder().thinkingLevel(properties.thinkingLevel().toUpperCase()));
        }
        return builder.build();
    }

    /** Conversion d'une exception du SDK ou du réseau (statut et type seulement dans les journaux). */
    static ExternalServiceException translate(String feature, RuntimeException e) {
        if (e instanceof ApiException api) {
            int code = api.code();
            log.warn("Gemini : erreur du fournisseur (statut {}, {})", code, api.status());
            if (code == 401 || code == 403 || (code == 400 && mentionsApiKey(api))) {
                return new ExternalServiceException(feature + " est mal configuré sur le serveur (clé d'API Gemini refusée).");
            }
            if (code == 429) {
                return new ExternalServiceException(feature
                        + " est momentanément saturé (quota Gemini atteint). Réessayez plus tard.");
            }
            if (code == 404) {
                return new ExternalServiceException(feature + " est mal configuré sur le serveur (modèle Gemini introuvable).");
            }
            if (code == 408 || code == 504) {
                return new ExternalServiceException(feature + " n'a pas répondu à temps. Réessayez plus tard.");
            }
            if (api instanceof ClientException) {
                return new ExternalServiceException(feature + " a rejeté la demande (erreur " + code + " du fournisseur).");
            }
            // ServerException (5xx) ou autre réponse d'erreur.
            return new ExternalServiceException(feature + " est indisponible pour le moment (erreur du fournisseur).");
        }
        if (isTimeout(e)) {
            log.warn("Gemini : délai dépassé ({})", e.getClass().getSimpleName());
            return new ExternalServiceException(feature + " n'a pas répondu à temps. Réessayez plus tard.");
        }
        // GenAiIOException (réseau) ou erreur inattendue du client.
        log.warn("Gemini : fournisseur injoignable ({})", e.getClass().getSimpleName());
        return new ExternalServiceException(feature + " est injoignable pour le moment. Réessayez plus tard.");
    }

    private static boolean mentionsApiKey(ApiException api) {
        String message = api.message();
        return message != null && message.toLowerCase().contains("api key");
    }

    private static boolean isTimeout(Throwable e) {
        for (Throwable cause = e; cause != null; cause = cause.getCause()) {
            if (cause instanceof InterruptedIOException) {
                return true;
            }
            if (cause.getCause() == cause) {
                break;
            }
        }
        return false;
    }

    /** Texte JSON de la première réponse candidate (parties de réflexion ignorées). */
    static String text(String feature, GenerateContentResponse response) {
        if (response.promptFeedback().flatMap(feedback -> feedback.blockReason()).isPresent()) {
            throw new ExternalServiceException(feature + " a refusé de traiter cette demande.");
        }
        List<Candidate> candidates = response.candidates().orElse(List.of());
        if (candidates.isEmpty()) {
            throw new ExternalServiceException(feature + " n'a renvoyé aucune réponse.");
        }
        Candidate candidate = candidates.getFirst();
        FinishReason.Known finish = candidate.finishReason().map(FinishReason::knownEnum).orElse(null);
        if (finish == FinishReason.Known.MAX_TOKENS) {
            throw new ExternalServiceException(feature + " a renvoyé une réponse tronquée. Simplifiez la demande.");
        }
        if (finish != null && REFUSALS.contains(finish)) {
            throw new ExternalServiceException(feature + " a refusé de traiter cette demande.");
        }
        List<String> texts = new ArrayList<>();
        for (Part part : candidate.content().flatMap(Content::parts).orElse(List.of())) {
            if (!part.thought().orElse(false)) {
                part.text().ifPresent(texts::add);
            }
        }
        String text = String.join("", texts).trim();
        if (text.isEmpty()) {
            throw new ExternalServiceException(feature + " n'a renvoyé aucune réponse.");
        }
        return text;
    }

    <T> T parse(String feature, String json, Class<T> type) {
        String body = json;
        if (body.startsWith("```")) {
            int start = body.indexOf('\n');
            int end = body.lastIndexOf("```");
            body = start >= 0 && end > start ? body.substring(start + 1, end) : body;
        }
        try {
            T value = mapper.readValue(body, type);
            if (value == null) {
                throw new ExternalServiceException(feature + " a renvoyé une réponse illisible. Réessayez.");
            }
            return value;
        } catch (JacksonException e) {
            log.warn("Gemini : réponse illisible ({})", e.getClass().getSimpleName());
            throw new ExternalServiceException(feature + " a renvoyé une réponse illisible. Réessayez.");
        }
    }
}
