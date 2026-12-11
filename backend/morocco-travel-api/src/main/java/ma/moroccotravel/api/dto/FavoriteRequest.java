package ma.moroccotravel.api.dto;

/** Ajout aux favoris d'une destination OU d'un service touristique : exactement une des deux cibles. */
public record FavoriteRequest(Long destinationId, Long listingId) implements TargetReference {
}
