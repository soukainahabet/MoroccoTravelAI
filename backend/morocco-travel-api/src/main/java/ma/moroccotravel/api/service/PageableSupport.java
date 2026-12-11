package ma.moroccotravel.api.service;

import ma.moroccotravel.api.exception.InvalidRequestException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Set;

/** Règles de pagination communes à tous les services : tri par défaut, liste blanche des champs, ordre stable. */
final class PageableSupport {

    /** Critère secondaire unique : garantit un ordre stable entre les pages en cas d'égalité. */
    private static final Sort TIE_BREAKER = Sort.by("id").ascending();

    private PageableSupport() {
    }

    /**
     * Applique le tri par défaut si aucun tri n'est demandé, refuse les champs de tri non autorisés
     * et ajoute "id" en dernier critère (s'il n'est pas déjà présent) pour une pagination stable.
     */
    static Pageable withValidatedSort(Pageable pageable, Set<String> sortableFields, Sort defaultSort) {
        Sort sort = pageable.getSort().isUnsorted() ? defaultSort : pageable.getSort();
        for (Sort.Order order : sort) {
            if (!sortableFields.contains(order.getProperty())) {
                throw new InvalidRequestException("Tri impossible sur le champ '%s'. Champs autorisés : %s"
                        .formatted(order.getProperty(), String.join(", ", sortableFields.stream().sorted().toList())));
            }
        }
        if (sort.getOrderFor("id") == null) {
            sort = sort.and(TIE_BREAKER);
        }
        return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), sort);
    }
}
