package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.NotNull;
import ma.moroccotravel.api.entity.ReviewStatus;

public record UpdateReviewStatusRequest(
        @NotNull(message = "Le statut est obligatoire")
        ReviewStatus status
) {
}
