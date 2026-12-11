package ma.moroccotravel.api.dto;

/**
 * Note moyenne (arrondie au dixième) et nombre d'avis visibles d'une cible.
 *
 * @param averageRating {@code null} s'il n'y a encore aucun avis
 */
public record RatingSummaryResponse(TargetType targetType, Long targetId, Double averageRating, long reviewCount) {
}
