package ma.moroccotravel.api.repository;

/**
 * Statistiques des avis visibles d'une cible, calculées par la base (aucune donnée dupliquée).
 *
 * @param average moyenne des notes, {@code null} s'il n'y a aucun avis
 * @param count   nombre d'avis visibles
 */
public record RatingStats(Double average, Long count) {
}
