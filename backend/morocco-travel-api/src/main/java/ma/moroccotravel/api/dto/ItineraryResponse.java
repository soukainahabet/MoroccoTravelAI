package ma.moroccotravel.api.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** Itinéraire détaillé : étapes dans l'ordre. */
public record ItineraryResponse(
        Long id,
        String title,
        String description,
        LocalDate startDate,
        LocalDate endDate,
        List<ItineraryItemResponse> items,
        Instant createdAt,
        Instant updatedAt
) {
}
