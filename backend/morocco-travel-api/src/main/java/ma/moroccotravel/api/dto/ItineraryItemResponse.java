package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.MealType;

import java.time.LocalDate;
import java.time.LocalTime;

public record ItineraryItemResponse(
        Long id,
        int position,
        TargetSummary target,
        LocalDate visitDate,
        LocalTime startTime,
        Integer durationMinutes,
        MealType mealType,
        String notes
) {
}
