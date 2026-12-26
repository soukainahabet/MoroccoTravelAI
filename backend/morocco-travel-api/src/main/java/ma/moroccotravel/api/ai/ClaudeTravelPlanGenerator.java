package ma.moroccotravel.api.ai;

import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.errors.AnthropicIoException;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.errors.PermissionDeniedException;
import com.anthropic.errors.RateLimitException;
import com.anthropic.errors.UnauthorizedException;
import com.anthropic.models.beta.AnthropicBeta;
import com.anthropic.models.beta.messages.BetaOutputConfig;
import com.anthropic.models.beta.messages.BetaStopReason;
import com.anthropic.models.beta.messages.StructuredMessage;
import com.anthropic.models.beta.messages.StructuredMessageCreateParams;
import com.anthropic.models.beta.messages.MessageCreateParams;
import jakarta.annotation.PreDestroy;
import ma.moroccotravel.api.exception.ExternalServiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.Optional;

/**
 * Fournisseur Claude (SDK officiel Anthropic). Sortie structurée (schéma {@link AiDraftPlan}), réflexion adaptative
 * (par défaut sur ce modèle), repli côté serveur en cas de refus de sécurité. Le client n'est créé que si une clé
 * est configurée ; la clé n'est jamais journalisée.
 */
public class ClaudeTravelPlanGenerator implements TravelPlanGenerator {

    static final String NOT_CONFIGURED = "L'assistant IA n'est pas configuré sur le serveur "
            + "(variable d'environnement ANTHROPIC_API_KEY absente ou assistant désactivé).";

    private static final Logger log = LoggerFactory.getLogger(ClaudeTravelPlanGenerator.class);

    private final AiProperties properties;
    private final AnthropicClient client;

    public ClaudeTravelPlanGenerator(AiProperties properties) {
        this.properties = properties;
        this.client = properties.configured()
                ? AnthropicOkHttpClient.builder()
                        .apiKey(properties.apiKey())
                        .timeout(properties.timeout())
                        .maxRetries(2)
                        .build()
                : null;
    }

    @Override
    public String providerName() {
        return "Anthropic Claude";
    }

    @Override
    public String model() {
        return properties.model();
    }

    @Override
    public boolean isConfigured() {
        return client != null;
    }

    @Override
    public AiDraftPlan generate(String systemPrompt, String userPrompt) {
        if (client == null) {
            throw new ExternalServiceException(NOT_CONFIGURED);
        }
        StructuredMessageCreateParams<AiDraftPlan> params = buildParams(systemPrompt, userPrompt);
        StructuredMessage<AiDraftPlan> response;
        try {
            response = client.beta().messages().create(params);
        } catch (UnauthorizedException | PermissionDeniedException e) {
            log.warn("Assistant IA : clé d'API refusée par le fournisseur (statut {})", e.statusCode());
            throw new ExternalServiceException("L'assistant IA est mal configuré sur le serveur (clé d'API refusée).");
        } catch (RateLimitException e) {
            throw new ExternalServiceException("L'assistant IA est momentanément saturé. Réessayez dans quelques instants.");
        } catch (AnthropicServiceException e) {
            log.warn("Assistant IA : erreur du fournisseur (statut {})", e.statusCode());
            throw new ExternalServiceException("L'assistant IA est indisponible pour le moment (erreur du fournisseur).");
        } catch (AnthropicIoException e) {
            log.warn("Assistant IA : fournisseur injoignable ({})", e.getClass().getSimpleName());
            throw new ExternalServiceException("L'assistant IA est injoignable pour le moment. Réessayez plus tard.");
        }

        Optional<BetaStopReason> stop = response.stopReason();
        if (stop.isPresent() && stop.get().equals(BetaStopReason.REFUSAL)) {
            throw new ExternalServiceException("L'assistant IA a refusé de traiter cette demande. Reformulez-la.");
        }
        if (stop.isPresent() && stop.get().equals(BetaStopReason.MAX_TOKENS)) {
            throw new ExternalServiceException("La réponse de l'assistant IA a été tronquée. Réduisez la durée du séjour.");
        }
        try {
            return response.content().stream()
                    .flatMap(block -> block.text().stream())
                    .map(text -> text.text())
                    .findFirst()
                    .orElseThrow(() -> new ExternalServiceException("L'assistant IA n'a renvoyé aucun plan."));
        } catch (ExternalServiceException e) {
            throw e;
        } catch (RuntimeException e) {
            log.warn("Assistant IA : réponse illisible ({})", e.getClass().getSimpleName());
            throw new ExternalServiceException("La réponse de l'assistant IA est illisible. Réessayez.");
        }
    }

    /** Requête Claude : schéma de sortie validé localement par le SDK à la construction (aucun appel réseau). */
    StructuredMessageCreateParams<AiDraftPlan> buildParams(String systemPrompt, String userPrompt) {
        return MessageCreateParams.builder()
                .model(properties.model())
                .maxTokens(properties.maxTokens())
                .system(systemPrompt)
                .addUserMessage(userPrompt)
                .outputConfig(AiDraftPlan.class, BetaOutputConfig.Effort.of(properties.effort()))
                .addBeta(AnthropicBeta.SERVER_SIDE_FALLBACK_2026_07_01)
                .fallbacksDefault()
                .build();
    }

    @PreDestroy
    void close() {
        if (client != null) {
            client.close();
        }
    }
}
