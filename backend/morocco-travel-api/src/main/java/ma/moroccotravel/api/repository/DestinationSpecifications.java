package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.DestinationCategory;
import org.springframework.data.jpa.domain.Specification;

/**
 * Critères de recherche réutilisables et combinables, sans écrire de SQL/JPQL.
 * Chaque méthode retourne {@code null} si le critère est absent : il est alors ignoré.
 */
public final class DestinationSpecifications {

    private DestinationSpecifications() {
    }

    /** Recherche partielle, insensible à la casse : "marr" trouve "Marrakech". */
    public static Specification<Destination> nameContains(String name) {
        if (isBlank(name)) {
            return null;
        }
        String pattern = "%" + name.trim().toLowerCase() + "%";
        return (root, query, cb) -> cb.like(cb.lower(root.get("name")), pattern);
    }

    public static Specification<Destination> cityEquals(String city) {
        return equalsIgnoreCase("city", city);
    }

    public static Specification<Destination> regionEquals(String region) {
        return equalsIgnoreCase("region", region);
    }

    public static Specification<Destination> categoryEquals(DestinationCategory category) {
        if (category == null) {
            return null;
        }
        return (root, query, cb) -> cb.equal(root.get("category"), category);
    }

    private static Specification<Destination> equalsIgnoreCase(String attribute, String value) {
        if (isBlank(value)) {
            return null;
        }
        String normalized = value.trim().toLowerCase();
        return (root, query, cb) -> cb.equal(cb.lower(root.get(attribute)), normalized);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
