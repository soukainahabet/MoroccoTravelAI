package ma.moroccotravel.api.dto;

/**
 * Étape facultative d'un itinéraire : destination secondaire et son rang dans l'ordre de visite (0..n-1, sans trou),
 * calculé à la lecture ; la position stockée peut présenter des trous après la suppression d'une destination.
 */
public record ItineraryStopResponse(int position, DestinationSummary destination) {
}
