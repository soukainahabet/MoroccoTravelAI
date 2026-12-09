package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.DestinationCategory;

import java.time.Instant;

public record DestinationResponse(
        Long id,
        String name,
        String description,
        String city,
        String region,
        DestinationCategory category,
        String imageUrl,
        Double latitude,
        Double longitude,
        Instant createdAt,
        Instant updatedAt
) {
}
