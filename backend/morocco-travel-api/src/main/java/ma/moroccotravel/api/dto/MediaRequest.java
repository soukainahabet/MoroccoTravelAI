package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import ma.moroccotravel.api.entity.MediaKind;
import org.hibernate.validator.constraints.URL;

/** Média décrit par son URL (aucun envoi de fichier). Position absente : ajouté en dernier. */
public record MediaRequest(
        @NotNull(message = "Le type de média est obligatoire")
        MediaKind mediaType,

        @NotBlank(message = "L'URL est obligatoire")
        @URL(message = "L'URL est invalide")
        @Pattern(regexp = ValidationPatterns.HTTP_URL, message = "L'URL doit commencer par http:// ou https://")
        @Size(max = 500, message = "L'URL ne doit pas dépasser 500 caractères")
        String url,

        @Size(max = 255, message = "La légende ne doit pas dépasser 255 caractères")
        String caption,

        @Min(value = 0, message = "La position doit être comprise entre 0 et 999")
        @Max(value = 999, message = "La position doit être comprise entre 0 et 999")
        Integer position
) {
}
