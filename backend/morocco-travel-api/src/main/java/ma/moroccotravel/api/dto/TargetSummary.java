package ma.moroccotravel.api.dto;

import java.math.BigDecimal;

/**
 * Résumé de l'élément visé (destination ou service touristique), suffisant pour l'affichage d'une liste.
 * Pour un service touristique, ville et région sont celles de sa destination. `type` donne la nature exacte
 * (DESTINATION, ACCOMMODATION, RESTAURANT, ACTIVITY, EVENT). Coordonnées : celles de l'élément lui-même,
 * nulles si non publiées. Prix : prix publié du service (tarif, prix moyen ou prix par nuit selon `priceUnit`),
 * nul s'il n'est pas communiqué et toujours nul pour une destination.
 */
public record TargetSummary(
        TargetType type,
        Long id,
        String name,
        String city,
        String region,
        String imageUrl,
        Long destinationId,
        Double latitude,
        Double longitude,
        BigDecimal price,
        PriceUnit priceUnit
) {
}
