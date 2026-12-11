package ma.moroccotravel.api.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;

/** Nouvel ordre complet des étapes : chaque étape de l'itinéraire exactement une fois. */
public record ReorderItemsRequest(
        @NotEmpty(message = "La liste des étapes est obligatoire")
        List<@NotNull(message = "Identifiant d'étape vide") Long> itemIds
) {
}
