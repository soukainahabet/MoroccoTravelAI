package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/**
 * Demande de réservation (sans paiement).
 * Hébergement : {@code startDate} = arrivée, {@code endDate} = départ (obligatoire, 30 nuits au plus).
 * Activité : {@code startDate} seule ({@code endDate} doit être absente).
 */
public record ReservationRequest(
        @NotNull(message = "Le service à réserver est obligatoire")
        Long listingId,

        @NotNull(message = "La date de début est obligatoire")
        LocalDate startDate,

        LocalDate endDate,

        @NotNull(message = "Le nombre de personnes est obligatoire")
        @Min(value = 1, message = "Le nombre de personnes doit être compris entre 1 et 20")
        @Max(value = 20, message = "Le nombre de personnes doit être compris entre 1 et 20")
        Integer guests,

        @Size(max = 1000, message = "Le message ne doit pas dépasser 1000 caractères")
        String message
) {
}
