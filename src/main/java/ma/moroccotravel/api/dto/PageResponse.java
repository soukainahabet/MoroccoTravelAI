package ma.moroccotravel.api.dto;

import org.springframework.data.domain.Page;

import java.util.List;
import java.util.function.Function;

/**
 * Réponse paginée stable et indépendante de l'implémentation Spring Data.
 * On évite de sérialiser directement {@link Page} (PageImpl) dont le format JSON n'est pas garanti.
 *
 * @param content       éléments de la page courante
 * @param number        numéro de la page courante (commence à 0)
 * @param size          taille de page demandée
 * @param totalElements nombre total d'éléments, toutes pages confondues
 * @param totalPages    nombre total de pages
 * @param first         true si c'est la première page
 * @param last          true si c'est la dernière page
 */
public record PageResponse<T>(
        List<T> content,
        int number,
        int size,
        long totalElements,
        int totalPages,
        boolean first,
        boolean last
) {

    /** Convertit une page d'entités en page de DTO en conservant les métadonnées. */
    public static <E, T> PageResponse<T> from(Page<E> page, Function<? super E, ? extends T> mapper) {
        return new PageResponse<>(
                page.getContent().stream().<T>map(mapper).toList(),
                page.getNumber(),
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.isFirst(),
                page.isLast()
        );
    }
}
