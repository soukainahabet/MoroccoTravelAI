package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.MediaKind;

import java.time.Instant;

public record MediaResponse(
        Long id,
        MediaKind mediaType,
        String url,
        String caption,
        int position,
        Instant createdAt,
        Instant updatedAt
) {
}
