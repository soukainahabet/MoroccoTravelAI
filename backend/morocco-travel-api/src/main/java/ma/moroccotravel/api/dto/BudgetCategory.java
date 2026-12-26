package ma.moroccotravel.api.dto;

/**
 * Enveloppes du budget d'un itinéraire : hébergement 40 %, restauration 30 %, transport et visites 30 %.
 * Le transport n'existe pas au catalogue : l'enveloppe TRANSPORT_AND_VISITS n'estime que les visites (activités,
 * événements) ; le reste est une provision, jamais une dépense inventée.
 */
public enum BudgetCategory {
    ACCOMMODATION(40),
    FOOD(30),
    TRANSPORT_AND_VISITS(30);

    private final int sharePercent;

    BudgetCategory(int sharePercent) {
        this.sharePercent = sharePercent;
    }

    public int sharePercent() {
        return sharePercent;
    }
}
