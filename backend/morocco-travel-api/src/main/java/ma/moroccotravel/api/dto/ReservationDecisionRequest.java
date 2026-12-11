package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.Size;

/** Décision d'un administrateur : note facultative transmise au demandeur. */
public record ReservationDecisionRequest(
        @Size(max = 1000, message = "La note ne doit pas dépasser 1000 caractères")
        String adminNote
) {
}
