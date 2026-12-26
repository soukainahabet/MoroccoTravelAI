package ma.moroccotravel.api.service;

/**
 * Publié dans la transaction qui crée un avis commenté ou change son commentaire ; traité après le commit par
 * {@link ReviewSentimentListener} (jamais si la transaction est annulée).
 */
public record ReviewCommentChangedEvent(Long reviewId) {
}
