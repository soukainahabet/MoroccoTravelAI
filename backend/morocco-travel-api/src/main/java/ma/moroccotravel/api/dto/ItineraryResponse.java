package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.TravelerProfile;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** Itinéraire détaillé : champs du planificateur et étapes dans l'ordre. */
public record ItineraryResponse(
        Long id,
        String title,
        String description,
        LocalDate startDate,
        LocalDate endDate,
        TravelerProfile travelerProfile,
        Integer travelerCount,
        BigDecimal budget,
        DestinationSummary mainDestination,
        List<ActivityCategory> preferences,
        List<ItineraryItemResponse> items,
        Instant createdAt,
        Instant updatedAt
) {
}
