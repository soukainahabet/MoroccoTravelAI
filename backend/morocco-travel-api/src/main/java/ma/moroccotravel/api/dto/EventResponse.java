package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.ListingStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;

public record EventResponse(
        Long id,
        DestinationSummary destination,
        String name,
        String description,
        String address,
        Double latitude,
        Double longitude,
        String imageUrl,
        ListingStatus status,
        EventCategory eventCategory,
        LocalDate startDate,
        LocalDate endDate,
        LocalTime startTime,
        BigDecimal price,
        Instant createdAt,
        Instant updatedAt
) {
}
