package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.TravelerProfile;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Set;

/**
 * Demande de plan à l'assistant IA. Destination, date d'arrivée et durée sont obligatoires ; le reste guide l'IA.
 * {@code message} : souhaits libres ou réponses aux questions posées par l'assistant.
 */
public record AssistantPlanRequest(
        @NotNull(message = "La destination est obligatoire")
        Long destinationId,

        @NotNull(message = "La date d'arrivée est obligatoire")
        LocalDate startDate,

        @NotNull(message = "La durée est obligatoire")
        @Min(value = 1, message = "La durée doit être comprise entre 1 et 10 jours")
        @Max(value = 10, message = "La durée doit être comprise entre 1 et 10 jours")
        Integer days,

        TravelerProfile travelerProfile,

        @Min(value = 1, message = "Le nombre de voyageurs doit être compris entre 1 et 20")
        @Max(value = 20, message = "Le nombre de voyageurs doit être compris entre 1 et 20")
        Integer travelerCount,

        @DecimalMin(value = "0", message = "Le budget ne peut pas être négatif")
        @DecimalMax(value = "9999999999.99", message = "Le budget est trop élevé")
        @Digits(integer = 10, fraction = 2, message = "Le budget doit avoir au plus 2 décimales")
        BigDecimal budget,

        @Size(max = 10, message = "Trop de préférences")
        Set<ActivityCategory> preferences,

        @Size(max = 1000, message = "Le message ne doit pas dépasser 1000 caractères")
        String message
) {
}
