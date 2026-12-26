package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.Standing;
import ma.moroccotravel.api.entity.TravelTheme;
import ma.moroccotravel.api.entity.TravelerProfile;

import tools.jackson.databind.annotation.JsonDeserialize;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Création ou modification d'un itinéraire (dates facultatives ; fin >= début ; 14 jours au plus quand les deux
 * dates sont données). Les champs du planificateur V11 (profil, voyageurs, budget en MAD, destination principale,
 * préférences) sont facultatifs ; en modification (PUT), un champ absent est remis à vide comme les autres champs.
 * <p>
 * Champs V12, à trois états en modification (PUT) :
 * <ul>
 *   <li>{@code currency}, {@code standing}, {@code theme} : champ absent ({@code null}) = valeur conservée ;
 *       {@code null} explicite ({@code Optional.empty()}) = valeur effacée ; valeur = mise à jour ;</li>
 *   <li>{@code stopDestinationIds} : absent ou {@code null} = étapes conservées ; {@code []} = toutes supprimées ;
 *       liste = remplacement dans l'ordre transmis (10 au plus, sans doublon, hors destination principale).</li>
 * </ul>
 * En création, absent et {@code null} reviennent au même : aucune valeur.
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
        Set<ActivityCategory> preferences,

        @JsonDeserialize(using = AbsentAsNullOptionalDeserializer.class)
        Optional<CurrencyCode> currency,

        @JsonDeserialize(using = AbsentAsNullOptionalDeserializer.class)
        Optional<Standing> standing,

        @JsonDeserialize(using = AbsentAsNullOptionalDeserializer.class)
        Optional<TravelTheme> theme,

        @Size(max = 10, message = "Un itinéraire compte au plus 10 étapes facultatives")
        List<@NotNull(message = "Une étape facultative doit indiquer une destination") Long> stopDestinationIds
) {
}
