package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.NotificationType;

import java.time.Instant;

public record NotificationResponse(
        Long id,
        NotificationType type,
        String title,
        String message,
        Long reservationId,
        boolean read,
        Instant readAt,
        Instant createdAt
) {
}
