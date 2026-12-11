package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.NotNull;

/** Administration : active ou désactive un compte. */
public record UpdateUserStatusRequest(
        @NotNull(message = "Le statut est obligatoire")
        Boolean enabled
) {
}
