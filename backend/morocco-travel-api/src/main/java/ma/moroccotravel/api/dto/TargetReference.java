package ma.moroccotravel.api.dto;

/** Requête visant une destination ou un service touristique : exactement un des deux identifiants. */
public interface TargetReference {
    Long destinationId();
    Long listingId();
}
