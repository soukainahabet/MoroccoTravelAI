package ma.moroccotravel.api.dto;

/**
 * Résultat d'un rattrapage de l'analyse de sentiment.
 *
 * @param processed avis lus dans ce lot
 * @param analyzed  avis dont le sentiment a été enregistré
 * @param remaining avis commentés restant à analyser
 * @param model     modèle utilisé
 */
public record SentimentBackfillResponse(int processed, int analyzed, long remaining, String model, String message) {
}
