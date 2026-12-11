package ma.moroccotravel.api.dto;

import java.time.Instant;
import java.time.LocalDate;

/** Itinéraire sans ses étapes (listes paginées). */
public record ItinerarySummaryResponse(
        Long id,
        String title,
        String description,
        LocalDate startDate,
        LocalDate endDate,
        Instant createdAt,
        Instant updatedAt
) {
}
