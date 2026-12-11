package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.ListingStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalTime;

public record AccommodationResponse(
        Long id,
        DestinationSummary destination,
        String name,
        String description,
        String address,
        Double latitude,
        Double longitude,
        String imageUrl,
        ListingStatus status,
        AccommodationType accommodationType,
        Integer starRating,
        BigDecimal pricePerNight,
        LocalTime checkInTime,
        LocalTime checkOutTime,
        Instant createdAt,
        Instant updatedAt
) {
}
