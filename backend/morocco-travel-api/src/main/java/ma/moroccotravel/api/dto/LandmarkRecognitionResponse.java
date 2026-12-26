package ma.moroccotravel.api.dto;

/**
 * Résultat de la reconnaissance d'un monument sur une photo (l'image n'est pas conservée).
 *
 * @param status       RECOGNIZED ou UNKNOWN (confiance insuffisante, monument non identifié ou hors du Maroc)
 * @param name         nom proposé par l'IA (null si UNKNOWN)
 * @param city         ville proposée par l'IA (null si UNKNOWN ou inconnue)
 * @param confidence   confiance de l'IA, de 0 à 1
 * @param description  description en français (null si UNKNOWN)
 * @param catalogMatch monument ou site culturel ACTIF du catalogue correspondant (null si aucun rapprochement sûr)
 */
public record LandmarkRecognitionResponse(
        String status,
        String name,
        String city,
        double confidence,
        String description,
        LandmarkCatalogMatch catalogMatch,
        String provider,
        String model
) {

    /** Fiche du catalogue rapprochée par le serveur (jamais un identifiant proposé par l'IA). */
    public record LandmarkCatalogMatch(Long listingId, String name, Long destinationId, String destinationName) {
    }
}
