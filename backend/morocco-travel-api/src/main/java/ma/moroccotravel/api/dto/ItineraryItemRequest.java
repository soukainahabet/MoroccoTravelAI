package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/**
 * Étape d'itinéraire : une destination OU un service touristique. Date de visite comprise dans les dates
 * de l'itinéraire si elles sont renseignées. Ajoutée en fin d'itinéraire (réordonner avec /items/order).
 */
public record ItineraryItemRequest(
        Long destinationId,

        Long listingId,

        LocalDate visitDate,

        @Min(value = 1, message = "La durée doit être comprise entre 1 et 1440 minutes")
        @Max(value = 1440, message = "La durée doit être comprise entre 1 et 1440 minutes")
        Integer durationMinutes,

        @Size(max = 1000, message = "Les notes ne doivent pas dépasser 1000 caractères")
        String notes
) implements TargetReference {
}
