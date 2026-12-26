package ma.moroccotravel.api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import ma.moroccotravel.api.entity.MealType;

import java.time.LocalTime;
import java.util.List;

/**
 * Plan de l'assistant modifié par le voyageur (étapes retirées ou déplacées), à revérifier sans nouvel appel à l'IA :
 * mêmes contrôles et même budget que pour un plan généré. {@code parameters} : ceux renvoyés avec le plan.
 */
public record AssistantEstimateRequest(
        @NotNull(message = "Les paramètres du plan sont obligatoires")
        @Valid
        AssistantPlanRequest parameters,
        @Size(max = 4000, message = "Le résumé est trop long")
        String summary,
        @Size(max = 4000, message = "L'explication est trop longue")
        String rationale,
        @NotNull(message = "Les jours sont obligatoires")
        @Size(max = TripLimits.MAX_DAYS, message = "Un plan ne peut pas dépasser " + TripLimits.MAX_DAYS + " jours")
        List<@Valid @NotNull Day> days
) {

    public record Day(
            @Min(value = 1, message = "Numéro de jour invalide")
            @Max(value = TripLimits.MAX_DAYS, message = "Numéro de jour invalide")
            int dayNumber,
            @Size(max = 150, message = "Le titre du jour ne doit pas dépasser 150 caractères")
            String title,
            @NotNull(message = "Les étapes du jour sont obligatoires")
            @Size(max = 30, message = "Trop d'étapes pour un jour")
            List<@Valid @NotNull Step> steps
    ) {
    }

    public record Step(
            @NotNull(message = "Le service est obligatoire")
            Long listingId,
            LocalTime startTime,
            @Min(value = 1, message = "La durée doit être comprise entre 1 et 1440 minutes")
            @Max(value = 1440, message = "La durée doit être comprise entre 1 et 1440 minutes")
            Integer durationMinutes,
            MealType mealType,
            @Size(max = 1000, message = "La note ne doit pas dépasser 1000 caractères")
            String note
    ) {
    }
}
