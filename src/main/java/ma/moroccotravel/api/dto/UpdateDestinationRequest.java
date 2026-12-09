package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import ma.moroccotravel.api.entity.DestinationCategory;
import org.hibernate.validator.constraints.URL;

public record UpdateDestinationRequest(
        @NotBlank(message = "Le nom est obligatoire")
        @Size(max = 150, message = "Le nom ne doit pas dépasser 150 caractères")
        String name,

        @NotBlank(message = "La description est obligatoire")
        @Size(max = 5000, message = "La description ne doit pas dépasser 5000 caractères")
        String description,

        @NotBlank(message = "La ville est obligatoire")
        @Size(max = 100, message = "La ville ne doit pas dépasser 100 caractères")
        String city,

        @NotBlank(message = "La région est obligatoire")
        @Size(max = 100, message = "La région ne doit pas dépasser 100 caractères")
        String region,

        @NotNull(message = "La catégorie est obligatoire")
        DestinationCategory category,

        @URL(message = "L'URL de l'image est invalide")
        @Size(max = 500, message = "L'URL de l'image ne doit pas dépasser 500 caractères")
        String imageUrl,

        @DecimalMin(value = "-90.0", message = "La latitude doit être comprise entre -90 et 90")
        @DecimalMax(value = "90.0", message = "La latitude doit être comprise entre -90 et 90")
        Double latitude,

        @DecimalMin(value = "-180.0", message = "La longitude doit être comprise entre -180 et 180")
        @DecimalMax(value = "180.0", message = "La longitude doit être comprise entre -180 et 180")
        Double longitude
) implements DestinationPayload {
}
