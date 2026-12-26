package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.ReviewSentiment;
import ma.moroccotravel.api.entity.ReviewStatus;

import java.time.Instant;

/**
 * Avis publié. L'auteur n'est exposé que sous la forme "Prénom N." (ni email ni identifiant).
 *
 * @param sentiment sentiment du commentaire déterminé par l'IA (null : non analysé ou sans commentaire)
 * @param mine true si l'avis appartient à l'utilisateur qui consulte (toujours false en accès anonyme)
 */
public record ReviewResponse(
        Long id,
        TargetSummary target,
        String authorName,
        int rating,
        String comment,
        ReviewStatus status,
        ReviewSentiment sentiment,
        boolean mine,
        Instant createdAt,
        Instant updatedAt
) {
}
