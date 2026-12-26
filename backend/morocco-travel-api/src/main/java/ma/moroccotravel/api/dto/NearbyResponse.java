package ma.moroccotravel.api.dto;

import java.util.List;

/**
 * Résultat de {@code GET /api/nearby}, lieux triés par distance croissante.
 *
 * @param latitude  position de recherche arrondie à 0,001° (jamais la valeur exacte reçue)
 * @param truncated vrai si d'autres lieux du rayon n'ont pas été renvoyés (limite atteinte)
 */
public record NearbyResponse(
        double latitude,
        double longitude,
        int radiusKm,
        int limit,
        boolean truncated,
        List<NearbyPlaceResponse> places
) {
}
