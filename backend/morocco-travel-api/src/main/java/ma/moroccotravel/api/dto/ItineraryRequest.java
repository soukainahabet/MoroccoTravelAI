package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.TravelerProfile;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Set;

/**
 * Création ou modification d'un itinéraire (dates facultatives ; fin >= début). Les champs du planificateur
 * (profil, voyageurs, budget, destination principale, préférences) sont facultatifs ; en modification (PUT),
 * un champ absent est remis à vide comme les autres champs.
 */
public record ItineraryRequest(
        @NotBlank(message = "Le titre est obligatoire")
        @Size(max = 150, message = "Le titre ne doit pas dépasser 150 caractères")
        String title,

        @Size(max = 2000, message = "La description ne doit pas dépasser 2000 caractères")
        String description,

        LocalDate startDate,

        LocalDate endDate,

        TravelerProfile travelerProfile,

        @Min(value = 1, message = "Le nombre de voyageurs doit être compris entre 1 et 20")
        @Max(value = 20, message = "Le nombre de voyageurs doit être compris entre 1 et 20")
        Integer travelerCount,

        @DecimalMin(value = "0", message = "Le budget ne peut pas être négatif")
        @DecimalMax(value = "9999999999.99", message = "Le budget est trop élevé")
        @Digits(integer = 10, fraction = 2, message = "Le budget doit avoir au plus 2 décimales")
        BigDecimal budget,

        Long mainDestinationId,

        @Size(max = 10, message = "Trop de préférences")
        Set<ActivityCategory> preferences
) {
}
