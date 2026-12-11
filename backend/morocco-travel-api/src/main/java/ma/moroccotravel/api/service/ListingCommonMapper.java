package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.ListingPayload;
import ma.moroccotravel.api.dto.ListingSummaryResponse;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Listing;
import org.springframework.stereotype.Component;

/** Mapping des champs communs à tous les services touristiques. */
@Component
public class ListingCommonMapper {

    private final TargetMapper targetMapper;

    public ListingCommonMapper(TargetMapper targetMapper) {
        this.targetMapper = targetMapper;
    }

    /** Applique les champs communs ; un statut absent laisse la valeur courante (ACTIVE pour un nouveau service). */
    public void applyCommon(Listing listing, ListingPayload payload, Destination destination) {
        listing.setDestination(destination);
        listing.setName(payload.name().trim());
        listing.setDescription(payload.description().trim());
        listing.setAddress(trimToNull(payload.address()));
        listing.setLatitude(payload.latitude());
        listing.setLongitude(payload.longitude());
        listing.setImageUrl(trimToNull(payload.imageUrl()));
        if (payload.status() != null) {
            listing.setStatus(payload.status());
        }
    }

    public ListingSummaryResponse toSummary(Listing listing) {
        return new ListingSummaryResponse(listing.getId(), listing.getType(), listing.getName(),
                targetMapper.toDestinationSummary(listing.getDestination()), listing.getImageUrl(),
                listing.getStatus(), listing.getCreatedAt(), listing.getUpdatedAt());
    }

    TargetMapper targetMapper() {
        return targetMapper;
    }

    static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
