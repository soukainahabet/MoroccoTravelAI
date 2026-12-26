package ma.moroccotravel.api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Enregistrement d'un plan (éventuellement modifié par le voyageur) comme itinéraire, en une seule transaction :
 * mêmes règles que la création d'itinéraire et l'ajout d'étapes.
 */
public record AssistantSaveRequest(
        @NotNull(message = "L'itinéraire est obligatoire")
        @Valid
        ItineraryRequest itinerary,

        @NotNull(message = "Les étapes sont obligatoires")
        @Size(max = 100, message = "Un itinéraire ne peut pas dépasser 100 étapes")
        List<@Valid @NotNull ItineraryItemRequest> items
) {
}
