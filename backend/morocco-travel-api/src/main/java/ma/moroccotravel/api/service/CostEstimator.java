package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.BudgetCategory;
import ma.moroccotravel.api.entity.Listing;
import org.hibernate.Hibernate;

import java.math.BigDecimal;

/**
 * Coût estimé d'un service du catalogue, seule règle de prix de l'application (itinéraires, budget, assistant IA).
 * Prix publiés uniquement, en MAD : un prix non communiqué donne un coût inconnu ({@code null}), jamais inventé.
 * <ul>
 *   <li>hébergement : prix par nuit, pour le groupe (non multiplié par le nombre de voyageurs : aucune notion de
 *       chambre au catalogue) ;</li>
 *   <li>restaurant (prix moyen), activité, événement : prix par personne × voyageurs ; un événement compte une fois
 *       par étape, même s'il dure plusieurs jours ;</li>
 *   <li>destination : aucune dépense.</li>
 * </ul>
 */
public final class CostEstimator {

    private CostEstimator() {
    }

    /** Prix publié du service (par nuit ou par personne), {@code null} s'il n'est pas communiqué. */
    public static BigDecimal unitPrice(Listing listing) {
        return TargetMapper.price(actual(listing)).amount();
    }

    /** Enveloppe du budget à laquelle se rattache la dépense du service. */
    public static BudgetCategory category(Listing listing) {
        return switch (actual(listing).getType()) {
            case ACCOMMODATION -> BudgetCategory.ACCOMMODATION;
            case RESTAURANT -> BudgetCategory.FOOD;
            case ACTIVITY, EVENT -> BudgetCategory.TRANSPORT_AND_VISITS;
        };
    }

    /**
     * Coût d'une étape pour le groupe : une nuit pour un hébergement, le prix par personne × voyageurs sinon ;
     * {@code null} si le prix n'est pas publié.
     */
    public static BigDecimal groupCost(Listing listing, int travelers) {
        BigDecimal price = unitPrice(listing);
        return price == null ? null : price.multiply(BigDecimal.valueOf(quantity(listing, travelers)));
    }

    /**
     * Nombre de fois que le prix unitaire est payé pour une étape : 1 pour un hébergement (prix par nuit pour le
     * groupe, non multiplié par le nombre de voyageurs), le nombre de voyageurs sinon (prix par personne).
     */
    public static int quantity(Listing listing, int travelers) {
        return category(listing) == BudgetCategory.ACCOMMODATION ? 1 : travelers;
    }

    private static Listing actual(Listing listing) {
        return (Listing) Hibernate.unproxy(listing);
    }
}
