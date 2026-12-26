package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import ma.moroccotravel.api.entity.MealType;

import java.time.LocalDate;
import java.time.LocalTime;

/**
 * Étape d'itinéraire : une destination OU un service touristique. Date de visite comprise dans les dates
 * de l'itinéraire si elles sont renseignées. Ajoutée en fin d'itinéraire (réordonner avec /items/order).
 * Heure de début et repas facultatifs ; un repas n'est accepté que pour un restaurant.
 */
public record ItineraryItemRequest(
        Long destinationId,
        Long listingId,
        LocalDate visitDate,
        LocalTime startTime,
        @Min(value = 1, message = "La durée doit être comprise entre 1 et 1440 minutes")
        @Max(value = 1440, message = "La durée doit être comprise entre 1 et 1440 minutes")
        Integer durationMinutes,
        MealType mealType,
        @Size(max = 1000, message = "Les notes ne doivent pas dépasser 1000 caractères")
        String notes
) implements TargetReference {
}
