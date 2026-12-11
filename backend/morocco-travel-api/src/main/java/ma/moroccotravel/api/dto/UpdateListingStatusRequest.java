package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.NotNull;
import ma.moroccotravel.api.entity.ListingStatus;

public record UpdateListingStatusRequest(
        @NotNull(message = "Le statut est obligatoire")
        ListingStatus status
) {
}
