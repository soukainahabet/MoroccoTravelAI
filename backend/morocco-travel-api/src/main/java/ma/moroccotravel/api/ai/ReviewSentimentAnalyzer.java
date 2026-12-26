package ma.moroccotravel.api.ai;

import ma.moroccotravel.api.entity.ReviewSentiment;

import java.util.List;
import java.util.Map;

/**
 * Analyse du sentiment des commentaires d'avis (POSITIVE, NEUTRAL, NEGATIVE), indépendante du fournisseur.
 * Une implémentation lève {@link ma.moroccotravel.api.exception.ExternalServiceException} si le fournisseur est
 * indisponible : jamais de sentiment simulé.
 */
public interface ReviewSentimentAnalyzer {

    /** Nombre maximal d'avis par appel. */
    int MAX_BATCH = 10;

    /** Commentaire à analyser ; la note n'est qu'un indice de contexte. */
    record ReviewText(long id, int rating, String comment) {
    }

    boolean isConfigured();

    /** Identifiant du modèle utilisé (enregistré avec le résultat). */
    String model();

    /**
     * Sentiment de chaque avis (au plus {@link #MAX_BATCH}) ; un avis absent du résultat n'a pas pu être classé.
     * Seuls les identifiants demandés sont renvoyés.
     */
    Map<Long, ReviewSentiment> analyze(List<ReviewText> reviews);
}
