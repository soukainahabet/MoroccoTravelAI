package ma.moroccotravel.api.dto;

import java.time.DayOfWeek;
import java.time.LocalTime;

public record OpeningHoursResponse(DayOfWeek dayOfWeek, LocalTime opensAt, LocalTime closesAt) {
}
