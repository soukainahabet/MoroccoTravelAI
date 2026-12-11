package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.NotNull;

import java.time.DayOfWeek;
import java.time.LocalTime;

/** Plage d'ouverture ("HH:mm"). Une heure de fermeture antérieure à l'ouverture signifie après minuit. */
public record OpeningHoursRequest(
        @NotNull(message = "Le jour est obligatoire")
        DayOfWeek dayOfWeek,

        @NotNull(message = "L'heure d'ouverture est obligatoire")
        LocalTime opensAt,

        @NotNull(message = "L'heure de fermeture est obligatoire")
        LocalTime closesAt
) {
}
