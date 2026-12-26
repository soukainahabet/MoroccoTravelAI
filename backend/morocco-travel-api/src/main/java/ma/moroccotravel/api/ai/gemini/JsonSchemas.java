package ma.moroccotravel.api.ai.gemini;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;

import java.lang.reflect.ParameterizedType;
import java.lang.reflect.RecordComponent;
import java.lang.reflect.Type;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Schéma JSON (sous-ensemble accepté par {@code responseJsonSchema} de Gemini) dérivé d'un record Java et de ses
 * {@link JsonPropertyDescription} : le même record décrit la réponse attendue pour Claude et pour Gemini.
 * Types pris en charge : String, entiers, décimaux, booléens, enums, List et records imbriqués.
 */
public final class JsonSchemas {

    private JsonSchemas() {
    }

    /** Schéma d'un objet : toutes les propriétés du record, dans l'ordre, toutes obligatoires. */
    public static Map<String, Object> of(Class<?> recordType) {
        if (!recordType.isRecord()) {
            throw new IllegalArgumentException(recordType.getName() + " n'est pas un record");
        }
        Map<String, Object> properties = new LinkedHashMap<>();
        List<String> required = new ArrayList<>();
        for (RecordComponent component : recordType.getRecordComponents()) {
            Map<String, Object> property = schemaOf(component.getGenericType());
            JsonPropertyDescription description = component.getAccessor().getAnnotation(JsonPropertyDescription.class);
            if (description != null) {
                property.put("description", description.value());
            }
            properties.put(component.getName(), property);
            required.add(component.getName());
        }
        Map<String, Object> schema = new LinkedHashMap<>();
        schema.put("type", "object");
        schema.put("properties", properties);
        schema.put("required", required);
        return schema;
    }

    private static Map<String, Object> schemaOf(Type type) {
        if (type instanceof ParameterizedType parameterized && parameterized.getRawType() == List.class) {
            Map<String, Object> schema = new LinkedHashMap<>();
            schema.put("type", "array");
            schema.put("items", schemaOf(parameterized.getActualTypeArguments()[0]));
            return schema;
        }
        if (!(type instanceof Class<?> clazz)) {
            throw new IllegalArgumentException("Type non pris en charge dans un schéma : " + type);
        }
        Map<String, Object> schema = new LinkedHashMap<>();
        if (clazz == String.class) {
            schema.put("type", "string");
        } else if (clazz == int.class || clazz == Integer.class || clazz == long.class || clazz == Long.class) {
            schema.put("type", "integer");
        } else if (clazz == double.class || clazz == Double.class || clazz == float.class || clazz == Float.class) {
            schema.put("type", "number");
        } else if (clazz == boolean.class || clazz == Boolean.class) {
            schema.put("type", "boolean");
        } else if (clazz.isEnum()) {
            schema.put("type", "string");
            schema.put("enum", Arrays.stream(clazz.getEnumConstants()).map(value -> ((Enum<?>) value).name()).toList());
        } else if (clazz.isRecord()) {
            return of(clazz);
        } else {
            throw new IllegalArgumentException("Type non pris en charge dans un schéma : " + clazz.getName());
        }
        return schema;
    }
}
