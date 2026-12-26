package ma.moroccotravel.api.dto;

/** Type de lieu renvoyé par {@code GET /api/nearby} : une destination ou un des quatre types de services. */
public enum NearbyPlaceType {
    DESTINATION, ACCOMMODATION, RESTAURANT, ACTIVITY, EVENT
}
