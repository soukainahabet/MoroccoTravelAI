package ma.moroccotravel.api.dto;

import java.time.LocalDate;

public record ItineraryItemResponse(
        Long id,
        int position,
        TargetSummary target,
        LocalDate visitDate,
        Integer durationMinutes,
        String notes
) {
}
