package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Avis sur une destination OU un service touristique : exactement une des deux cibles. */
public record CreateReviewRequest(
        Long destinationId,

        Long listingId,

        @NotNull(message = "La note est obligatoire")
        @Min(value = 1, message = "La note doit être comprise entre 1 et 5")
        @Max(value = 5, message = "La note doit être comprise entre 1 et 5")
        Integer rating,

        @Size(max = 2000, message = "Le commentaire ne doit pas dépasser 2000 caractères")
        String comment
) implements TargetReference {
}
