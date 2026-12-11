package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.ListingStatus;

import java.math.BigDecimal;
import java.time.Instant;

public record ActivityResponse(
        Long id,
        DestinationSummary destination,
        String name,
        String description,
        String address,
        Double latitude,
        Double longitude,
        String imageUrl,
        ListingStatus status,
        ActivityCategory activityCategory,
        Integer durationMinutes,
        BigDecimal price,
        Instant createdAt,
        Instant updatedAt
) {
}
