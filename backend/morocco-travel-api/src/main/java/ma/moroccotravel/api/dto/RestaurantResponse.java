package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.PriceRange;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** Horaires triés du lundi au dimanche, puis par heure d'ouverture. */
public record RestaurantResponse(
        Long id,
        DestinationSummary destination,
        String name,
        String description,
        String address,
        Double latitude,
        Double longitude,
        String imageUrl,
        ListingStatus status,
        String cuisine,
        PriceRange priceRange,
        BigDecimal averagePrice,
        List<OpeningHoursResponse> openingHours,
        Instant createdAt,
        Instant updatedAt
) {
}
