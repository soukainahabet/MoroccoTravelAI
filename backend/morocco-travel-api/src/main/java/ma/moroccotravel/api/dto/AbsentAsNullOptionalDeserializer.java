package ma.moroccotravel.api.dto;

import tools.jackson.core.JsonParser;
import tools.jackson.databind.BeanProperty;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.JavaType;
import tools.jackson.databind.ValueDeserializer;

import java.util.Optional;

/**
 * Champ {@code Optional<T>} d'un corps JSON à trois états (modification partielle) :
 * <ul>
 *   <li>propriété absente → {@code null} (valeur conservée) ;</li>
 *   <li>propriété à {@code null} → {@code Optional.empty()} (valeur effacée) ;</li>
 *   <li>valeur → {@code Optional.of(valeur)}, lue par le désérialiseur standard de {@code T} (une valeur d'enum
 *       inconnue reste une erreur 400).</li>
 * </ul>
 * Nécessaire car Jackson 3 désérialise un {@code Optional} absent en {@code Optional.empty()}, comme un {@code null}.
 * À poser sur le composant du record : {@code @JsonDeserialize(using = AbsentAsNullOptionalDeserializer.class)}.
 */
public class AbsentAsNullOptionalDeserializer extends ValueDeserializer<Optional<?>> {

    private final ValueDeserializer<Object> valueDeserializer;

    public AbsentAsNullOptionalDeserializer() {
        this(null);
    }

    private AbsentAsNullOptionalDeserializer(ValueDeserializer<Object> valueDeserializer) {
        this.valueDeserializer = valueDeserializer;
    }

    @Override
    public ValueDeserializer<?> createContextual(DeserializationContext ctxt, BeanProperty property) {
        JavaType valueType = property.getType().containedType(0);
        return new AbsentAsNullOptionalDeserializer(ctxt.findContextualValueDeserializer(valueType, property));
    }

    @Override
    public Optional<?> deserialize(JsonParser parser, DeserializationContext ctxt) {
        if (valueDeserializer == null) {
            throw new IllegalStateException("Désérialiseur non contextualisé");
        }
        return Optional.ofNullable(valueDeserializer.deserialize(parser, ctxt));
    }

    /** Propriété présente avec la valeur JSON {@code null}. */
    @Override
    public Object getNullValue(DeserializationContext ctxt) {
        return Optional.empty();
    }

    /** Propriété absente du corps JSON. */
    @Override
    public Object getAbsentValue(DeserializationContext ctxt) {
        return null;
    }
}
