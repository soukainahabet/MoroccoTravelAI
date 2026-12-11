package ma.moroccotravel.api.dto;

/** Cible désignée par les paramètres de requête ?destinationId= OU ?listingId=. */
public record TargetQuery(Long destinationId, Long listingId) implements TargetReference {
}
