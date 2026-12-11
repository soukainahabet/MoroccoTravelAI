package ma.moroccotravel.api.dto;

/**
 * Résumé de l'élément visé (destination ou service touristique), suffisant pour l'affichage d'une liste.
 * Pour un service touristique, ville et région sont celles de sa destination.
 */
public record TargetSummary(
        TargetType type,
        Long id,
        String name,
        String city,
        String region,
        String imageUrl,
        Long destinationId
) {
}
