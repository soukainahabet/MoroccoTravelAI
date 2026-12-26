package ma.moroccotravel.api.ai.gemini;

import ma.moroccotravel.api.ai.AiDraftPlan;
import ma.moroccotravel.api.ai.LandmarkRecognizer;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Schéma JSON envoyé à Gemini : dérivé des mêmes records (et descriptions) que la sortie structurée de Claude. */
@SuppressWarnings("unchecked")
class JsonSchemasTest {

    @Test
    void draftPlanSchema_describesNestedDaysAndSteps() {
        Map<String, Object> schema = JsonSchemas.of(AiDraftPlan.class);

        assertThat(schema).containsEntry("type", "object");
        assertThat((List<String>) schema.get("required"))
                .containsExactly("status", "questions", "summary", "rationale", "days");
        Map<String, Object> properties = (Map<String, Object>) schema.get("properties");
        assertThat((Map<String, Object>) properties.get("status"))
                .containsEntry("type", "string")
                .extractingByKey("description").asString().contains("NEEDS_INFO");
        Map<String, Object> days = (Map<String, Object>) properties.get("days");
        assertThat(days).containsEntry("type", "array");
        Map<String, Object> day = (Map<String, Object>) days.get("items");
        Map<String, Object> steps = (Map<String, Object>) ((Map<String, Object>) day.get("properties")).get("steps");
        Map<String, Object> step = (Map<String, Object>) steps.get("items");
        Map<String, Object> stepProperties = (Map<String, Object>) step.get("properties");
        assertThat((Map<String, Object>) stepProperties.get("listingId")).containsEntry("type", "integer");
        assertThat((Map<String, Object>) stepProperties.get("durationMinutes")).containsEntry("type", "integer");
        assertThat((Map<String, Object>) ((Map<String, Object>) properties.get("questions")).get("items"))
                .containsEntry("type", "string");
    }

    @Test
    void enumsBooleansAndNumbers_areTyped() {
        Map<String, Object> landmark = (Map<String, Object>) JsonSchemas.of(LandmarkRecognizer.Candidate.class)
                .get("properties");
        assertThat((Map<String, Object>) landmark.get("inMorocco")).containsEntry("type", "boolean");
        assertThat((Map<String, Object>) landmark.get("confidence")).containsEntry("type", "number");

        Map<String, Object> batch = JsonSchemas.of(GeminiReviewSentimentAnalyzer.SentimentBatch.Item.class);
        assertThat((Map<String, Object>) ((Map<String, Object>) batch.get("properties")).get("sentiment"))
                .containsEntry("type", "string")
                .containsEntry("enum", List.of("POSITIVE", "NEUTRAL", "NEGATIVE"));
    }

    @Test
    void nonRecord_isRejected() {
        assertThatThrownBy(() -> JsonSchemas.of(String.class)).isInstanceOf(IllegalArgumentException.class);
    }
}
