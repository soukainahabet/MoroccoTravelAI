package ma.moroccotravel.api.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Lieu réel du catalogue proche d'une position, avec sa distance exacte (Haversine, mètres).
 *
 * @param category  valeur d'enum du lieu : catégorie de destination, type d'hébergement, catégorie d'activité ou
 *                  d'événement ; null pour un restaurant
 * @param cuisine   restaurant uniquement (texte libre), sinon null
 * @param startDate événement uniquement, sinon null
 * @param endDate   événement uniquement, sinon null
 * @param price     prix enregistré en MAD, null si inconnu ou pour une destination : prix par nuit (hébergement),
 *                  prix par personne (activité, événement), prix moyen par personne (restaurant)
 */
public record NearbyPlaceResponse(
        NearbyPlaceType type,
        Long id,
        String name,
        String category,
        String cuisine,
        String city,
        String region,
        double latitude,
        double longitude,
        long distanceMeters,
        String imageUrl,
        LocalDate startDate,
        LocalDate endDate,
        BigDecimal price
) {
}
