package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;

import java.time.Instant;

/** Vue d'administration du catalogue, tous types confondus. */
public record ListingSummaryResponse(
        Long id,
        ListingType type,
        String name,
        DestinationSummary destination,
        String imageUrl,
        ListingStatus status,
        Instant createdAt,
        Instant updatedAt
) {
}
