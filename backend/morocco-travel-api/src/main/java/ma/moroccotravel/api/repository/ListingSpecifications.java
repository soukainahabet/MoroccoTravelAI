package ma.moroccotravel.api.repository;

import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Root;
import ma.moroccotravel.api.entity.Destination;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingStatus;
import org.springframework.data.jpa.domain.Specification;

import java.util.Locale;

/**
 * Critères communs aux services touristiques, réutilisables pour chaque type (hébergement, restaurant...).
 * Chaque méthode retourne {@code null} si le critère est absent : il est alors ignoré.
 * Les motifs LIKE échappent les caractères spéciaux saisis par l'utilisateur ({@code %}, {@code _}, {@code \}).
 */
public final class ListingSpecifications {

    private static final char ESCAPE = '\\';

    private ListingSpecifications() {
    }

    public static <T extends Listing> Specification<T> isActive() {
        return (root, query, cb) -> cb.equal(root.get("status"), ListingStatus.ACTIVE);
    }

    public static <T extends Listing> Specification<T> destinationIdEquals(Long destinationId) {
        if (destinationId == null) {
            return null;
        }
        return (root, query, cb) -> cb.equal(root.get("destination").get("id"), destinationId);
    }

    /** Recherche partielle insensible à la casse sur le nom. */
    public static <T extends Listing> Specification<T> nameContains(String name) {
        if (isBlank(name)) {
            return null;
        }
        String pattern = "%" + escapeLike(name.trim().toLowerCase(Locale.ROOT)) + "%";
        return (root, query, cb) -> cb.like(cb.lower(root.get("name")), pattern, ESCAPE);
    }

    public static <T extends Listing> Specification<T> cityEquals(String city) {
        return destinationAttributeEquals("city", city);
    }

    public static <T extends Listing> Specification<T> regionEquals(String region) {
        return destinationAttributeEquals("region", region);
    }

    /** Égalité simple sur un attribut propre au type (catégorie, gamme de prix...). */
    public static <T extends Listing> Specification<T> attributeEquals(String attribute, Object value) {
        if (value == null) {
            return null;
        }
        return (root, query, cb) -> cb.equal(root.get(attribute), value);
    }

    public static <T extends Listing, V extends Comparable<? super V>> Specification<T> attributeAtMost(
            String attribute, V max) {
        if (max == null) {
            return null;
        }
        return (root, query, cb) -> cb.lessThanOrEqualTo(root.<V>get(attribute), max);
    }

    public static <T extends Listing, V extends Comparable<? super V>> Specification<T> attributeAtLeast(
            String attribute, V min) {
        if (min == null) {
            return null;
        }
        return (root, query, cb) -> cb.greaterThanOrEqualTo(root.<V>get(attribute), min);
    }

    public static <T extends Listing> Specification<T> attributeContains(String attribute, String value) {
        if (isBlank(value)) {
            return null;
        }
        String pattern = "%" + escapeLike(value.trim().toLowerCase(Locale.ROOT)) + "%";
        return (root, query, cb) -> cb.like(cb.lower(root.get(attribute)), pattern, ESCAPE);
    }

    private static <T extends Listing> Specification<T> destinationAttributeEquals(String attribute, String value) {
        if (isBlank(value)) {
            return null;
        }
        String normalized = value.trim().toLowerCase(Locale.ROOT);
        return (root, query, cb) -> cb.equal(cb.lower(destination(root).get(attribute)), normalized);
    }

    /** Jointure vers la destination (réutilise le fetch de l'EntityGraph s'il existe déjà). */
    private static Join<?, Destination> destination(Root<? extends Listing> root) {
        return root.join("destination", JoinType.INNER);
    }

    static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
