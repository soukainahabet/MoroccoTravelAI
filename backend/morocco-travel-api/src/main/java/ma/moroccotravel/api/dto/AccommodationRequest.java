package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import ma.moroccotravel.api.entity.AccommodationType;
import ma.moroccotravel.api.entity.ListingStatus;
import org.hibernate.validator.constraints.URL;

import java.math.BigDecimal;
import java.time.LocalTime;

/** Création ou remplacement complet (PUT) d'un hébergement. Prix indicatif par nuit, en dirhams. */
public record AccommodationRequest(
        @NotNull(message = "La destination est obligatoire")
        Long destinationId,

        @NotBlank(message = "Le nom est obligatoire")
        @Size(max = 150, message = "Le nom ne doit pas dépasser 150 caractères")
        String name,

        @NotBlank(message = "La description est obligatoire")
        @Size(max = 5000, message = "La description ne doit pas dépasser 5000 caractères")
        String description,

        @Size(max = 255, message = "L'adresse ne doit pas dépasser 255 caractères")
        String address,

        @DecimalMin(value = "-90.0", message = "La latitude doit être comprise entre -90 et 90")
        @DecimalMax(value = "90.0", message = "La latitude doit être comprise entre -90 et 90")
        Double latitude,

        @DecimalMin(value = "-180.0", message = "La longitude doit être comprise entre -180 et 180")
        @DecimalMax(value = "180.0", message = "La longitude doit être comprise entre -180 et 180")
        Double longitude,

        @URL(message = "L'URL de l'image est invalide")
        @Pattern(regexp = ValidationPatterns.HTTP_URL, message = "L'URL de l'image doit commencer par http:// ou https://")
        @Size(max = 500, message = "L'URL de l'image ne doit pas dépasser 500 caractères")
        String imageUrl,

        ListingStatus status,

        @NotNull(message = "Le type d'hébergement est obligatoire")
        AccommodationType accommodationType,

        @Min(value = 1, message = "Le nombre d'étoiles doit être compris entre 1 et 5")
        @Max(value = 5, message = "Le nombre d'étoiles doit être compris entre 1 et 5")
        Integer starRating,

        @DecimalMin(value = "0.00", message = "Le prix par nuit doit être positif ou nul")
        @Digits(integer = 8, fraction = 2, message = "Le prix doit comporter au plus 8 chiffres avant la virgule et 2 après")
        BigDecimal pricePerNight,

        LocalTime checkInTime,

        LocalTime checkOutTime
) implements ListingPayload {
}
