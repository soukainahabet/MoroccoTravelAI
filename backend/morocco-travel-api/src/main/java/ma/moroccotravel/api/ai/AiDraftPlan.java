package ma.moroccotravel.api.ai;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;

import java.util.List;

/**
 * Réponse structurée attendue du modèle (schéma JSON dérivé de ce record). Elle n'est jamais renvoyée telle quelle :
 * le service vérifie chaque identifiant contre le catalogue réel et recalcule dates et coûts.
 */
public record AiDraftPlan(
        @JsonPropertyDescription("PLAN si un itinéraire est proposé, NEEDS_INFO s'il manque une information indispensable")
        String status,
        @JsonPropertyDescription("Questions à poser au voyageur quand status vaut NEEDS_INFO (sinon liste vide)")
        List<String> questions,
        @JsonPropertyDescription("Résumé du voyage proposé, en français (2 à 4 phrases)")
        String summary,
        @JsonPropertyDescription("Explication des choix (rythme, préférences, budget), en français")
        String rationale,
        @JsonPropertyDescription("Un élément par jour du séjour, dayNumber de 1 à la durée demandée")
        List<Day> days
) {

    public record Day(
            @JsonPropertyDescription("Numéro du jour, 1 pour le jour d'arrivée")
            int dayNumber,
            @JsonPropertyDescription("Titre court de la journée, en français")
            String title,
            @JsonPropertyDescription("Étapes de la journée dans l'ordre chronologique")
            List<Step> steps
    ) {
    }

    public record Step(
            @JsonPropertyDescription("Identifiant (id) d'un service du catalogue fourni ; jamais un identifiant inventé")
            long listingId,
            @JsonPropertyDescription("Heure de début au format HH:mm (24 h)")
            String startTime,
            @JsonPropertyDescription("Durée estimée en minutes (1 à 1440)")
            int durationMinutes,
            @JsonPropertyDescription("Pour un restaurant : BREAKFAST, LUNCH ou DINNER ; sinon NONE")
            String mealType,
            @JsonPropertyDescription("Pourquoi cette étape, conseil pratique (une phrase, en français)")
            String note
    ) {
    }
}
