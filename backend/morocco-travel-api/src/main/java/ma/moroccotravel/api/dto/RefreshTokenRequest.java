package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.NotBlank;

public record RefreshTokenRequest(
        @NotBlank(message = "Le refresh token est obligatoire")
        String refreshToken
) {

    @Override
    public String toString() {
        return "RefreshTokenRequest[***]";
    }
}
