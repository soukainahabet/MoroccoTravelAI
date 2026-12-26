package ma.moroccotravel.api.dto;

import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.MealType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

/**
 * Plan proposé par l'assistant IA, vérifié par le serveur : chaque étape est un service ACTIF du catalogue réel,
 * les dates sont recalculées et les coûts estimés à partir des prix du catalogue (jamais des prix de l'IA), avec la
 * même règle que le budget d'un itinéraire enregistré ({@code BudgetCalculator}). Le calcul se fait en MAD (prix du
 * catalogue) ; tous les montants de la réponse ({@code budget}, {@code estimatedTotal}, {@code budgetBreakdown}, coûts
 * des jours et des étapes, {@code unitPrice}) sont exprimés dans {@code currency}, avec un seul taux par réponse.
 * Aucune réservation n'est faite ni garantie.
 *
 * @param status          PLAN (plan proposé) ou NEEDS_INFO (questions à poser au voyageur)
 * @param estimatedTotal  dépenses estimées ({@code budgetBreakdown.estimatedSpent}) ; {@code costComplete} faux si un
 *                        prix manque au catalogue
 * @param withinBudget    null si aucun budget n'est fourni
 * @param warnings        étapes écartées ou ajustées par le serveur, limites de l'estimation
 * @param parameters      paramètres réellement utilisés pour ce plan (à reprendre pour l'enregistrer)
 * @param budgetBreakdown budget détaillé (40/30/30, nuits, jours), identique à celui de l'itinéraire enregistré ;
 *                        null pour NEEDS_INFO
 * @param complete        faux si le programme est incomplet ({@code issues} non vide) ou s'il ne s'agit pas d'un plan
 * @param issues          contrôles de qualité non bloquants : jours manquants, journées sans activité, nuits sans
 *                        hébergement, activités en double
 * @param currency        devise des montants (celle de la demande, MAD par défaut)
 * @param exchangeRate    taux utilisé : 1 MAD = {@code exchangeRate} {@code currency} ; null pour MAD, de même que sa
 *                        date de publication et sa source (montants indicatifs)
 * @param advisories      informations non bloquantes sur les limites du catalogue et les préférences (codes
 *                        {@code CATALOG_TRUNCATED}, {@code CATALOG_CAP_REACHED}, {@code PREFERENCE_UNAVAILABLE},
 *                        {@code PREFERENCE_UNVERIFIABLE}) ; jamais null, vide si rien à signaler et pour NEEDS_INFO ;
 *                        indépendantes de {@code warnings}, {@code issues} et {@code complete} ; recalculées par le
 *                        serveur à chaque réponse, jamais enregistrées
 */
public record AssistantPlanResponse(
        String status,
        List<String> questions,
        String summary,
        String rationale,
        DestinationSummary destination,
        LocalDate startDate,
        LocalDate endDate,
        int travelerCount,
        BigDecimal budget,
        BigDecimal estimatedTotal,
        boolean costComplete,
        Boolean withinBudget,
        List<Day> days,
        List<String> warnings,
        String provider,
        String model,
        AssistantPlanRequest parameters,
        BudgetBreakdownResponse budgetBreakdown,
        boolean complete,
        List<Issue> issues,
        CurrencyCode currency,
        BigDecimal exchangeRate,
        LocalDate exchangeRateDate,
        String exchangeRateSource,
        List<Advisory> advisories
) {

    /** @param estimatedCost dépenses estimées du jour (la nuit compte le jour où elle commence) */
    public record Day(int dayNumber, LocalDate date, String title, BigDecimal estimatedCost, List<Step> steps) {
    }

    /**
     * @param unitPrice     prix catalogue (par nuit, par personne ou prix moyen selon {@code priceUnit})
     * @param estimatedCost coût estimé de l'étape pour le groupe ; null si le prix n'est pas communiqué
     * @param nightsCounted hébergement : nuits payées à cette étape ; null pour les autres types
     */
    public record Step(Long listingId, ListingType type, String name, String imageUrl, LocalTime startTime,
                       Integer durationMinutes, MealType mealType, String note, BigDecimal unitPrice,
                       String priceUnit, BigDecimal estimatedCost, Integer nightsCounted) {
    }

    /**
     * Défaut de qualité du programme, signalé sans rien supprimer.
     *
     * @param code      MISSING_DAY, EMPTY_DAY, UNCOVERED_NIGHTS ou DUPLICATE_ACTIVITY
     * @param dayNumber jour concerné, null si le constat porte sur plusieurs jours
     */
    public record Issue(String code, Integer dayNumber, String message) {
    }

    /** Information non bloquante, sans effet sur {@code complete} ni sur l'enregistrement. */
    public record Advisory(String code, String message) {
    }
}
