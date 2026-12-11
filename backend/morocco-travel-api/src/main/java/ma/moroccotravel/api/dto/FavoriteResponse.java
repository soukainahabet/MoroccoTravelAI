package ma.moroccotravel.api.dto;

import java.time.Instant;

public record FavoriteResponse(Long id, TargetSummary target, Instant createdAt) {
}
