package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.ReservationStatus;

import java.time.Instant;
import java.time.LocalDate;

public record ReservationResponse(
        Long id,
        ReservationStatus status,
        TargetSummary listing,
        RequesterSummary requester,
        LocalDate startDate,
        LocalDate endDate,
        int guests,
        String message,
        String adminNote,
        Instant decidedAt,
        Instant createdAt,
        Instant updatedAt
) {
}
