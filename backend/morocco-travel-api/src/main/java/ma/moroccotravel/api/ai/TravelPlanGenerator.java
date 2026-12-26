package ma.moroccotravel.api.ai;

/**
 * Abstraction du fournisseur d'IA générant un brouillon de plan de voyage. Une implémentation doit lever
 * {@link ma.moroccotravel.api.exception.ExternalServiceException} si le fournisseur est indisponible, non configuré
 * ou refuse la demande : jamais de réponse simulée.
 */
public interface TravelPlanGenerator {

    /** Nom affichable du fournisseur (ex. « Anthropic Claude »). */
    String providerName();

    /** Identifiant du modèle utilisé. */
    String model();

    /** Vrai si le fournisseur est activé et configuré côté serveur. */
    boolean isConfigured();

    /** Nom de la variable d'environnement portant la clé (jamais sa valeur), pour le message « non configuré ». */
    default String apiKeyVariable() {
        return "ANTHROPIC_API_KEY";
    }

    /** Génère un brouillon structuré à partir des instructions système et de la demande (catalogue inclus). */
    AiDraftPlan generate(String systemPrompt, String userPrompt);
}
