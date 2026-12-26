package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.BudgetAmounts;
import ma.moroccotravel.api.dto.BudgetBreakdownResponse;
import ma.moroccotravel.api.dto.BudgetCategory;
import ma.moroccotravel.api.dto.BudgetDayResponse;
import ma.moroccotravel.api.dto.BudgetEnvelopeResponse;
import ma.moroccotravel.api.entity.ItineraryItem;
import ma.moroccotravel.api.entity.Listing;
import org.hibernate.Hibernate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Budget d'un itinéraire, en {@link BigDecimal} (centime, arrondi au plus proche), dans la devise d'affichage
 * ({@link MoneyConverter} : MAD par défaut). Aucun état, aucune base : recalculé à chaque réponse. Règles :
 * <ul>
 *   <li>Enveloppes : hébergement = budget × 40 %, restauration = budget × 30 %, transport et visites = le reste (la
 *       somme vaut exactement le budget). Toujours 40/30/30, même pour un séjour d'un jour (sans nuit).</li>
 *   <li>Coûts : {@link CostEstimator} (prix publiés ; prix inconnu exclu, compté et signalé). Le transport n'est
 *       jamais estimé.</li>
 *   <li>Nuits, quand les deux dates sont connues : jours − 1. La nuit du jour J est payée au prix de l'hébergement
 *       daté de J ou, à défaut, du dernier hébergement daté avant J ; une nuit sans hébergement n'est pas estimée.
 *       Un hébergement du dernier jour ne compte aucune nuit. Sans dates, ou pour un hébergement sans date : une nuit
 *       par étape, avec un avertissement.</li>
 *   <li>Devise : le budget stocké en MAD et chaque prix publié (MAD) sont convertis au centime avec le taux figé de
 *       l'itinéraire ; le coût d'une étape vaut le prix converti × quantité (nuits ou voyageurs), puis tout est
 *       additionné et réparti dans la devise : toutes les sommes restent exactes.</li>
 *   <li>Jours : une étape compte le jour de sa date, une nuit le jour où elle commence ; les étapes sans date vont dans
 *       « À planifier » (comptées dans les totaux et les enveloppes). Part prévue par jour : hébergement ÷ nuits,
 *       restauration et transport-visites ÷ jours ; le dernier jour (ou la dernière nuit) reçoit les centimes
 *       restants, de sorte que la somme des jours vaut exactement l'enveloppe.</li>
 *   <li>Budget nul (0 MAD) : valide, toute dépense estimée est un dépassement. Budget absent : dépenses seulement.</li>
 * </ul>
 */
public final class BudgetCalculator {

    private static final BigDecimal ACCOMMODATION_SHARE = new BigDecimal("0.40");
    private static final BigDecimal FOOD_SHARE = new BigDecimal("0.30");
    private static final int MAX_LISTED_DATES = 5;
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMMM", Locale.FRENCH);

    private BudgetCalculator() {
    }

    /** Coût d'une étape ; {@code category} et {@code estimatedCost} nuls pour une destination. */
    public record ItemCost(BudgetCategory category, BigDecimal estimatedCost, BigDecimal unitPrice,
                           Integer nightsCounted, boolean priceUnknown) {
        static final ItemCost NONE = new ItemCost(null, null, null, null, false);
    }

    /** Budget et coût de chaque étape (clé : id de l'étape, ou {@link Line#key()} pour des étapes provisoires). */
    public record Result(BudgetBreakdownResponse breakdown, Map<Long, ItemCost> items) {
    }

    /**
     * Étape soumise au calcul : enregistrée ({@link #of(ItineraryItem)}) ou provisoire (plan de l'assistant IA, pas
     * encore enregistré). Même règle dans les deux cas : il n'existe qu'une implémentation du budget.
     *
     * @param key       identifiant de l'étape dans le résultat (id en base, ou numéro provisoire)
     * @param position  ordre de l'étape (départage deux hébergements du même jour : le dernier l'emporte)
     * @param visitDate date de l'étape (null : « À planifier »)
     * @param listing   service du catalogue (null : destination, sans coût)
     */
    public record Line(Long key, int position, LocalDate visitDate, Listing listing) {

        public static Line of(ItineraryItem item) {
            Listing listing = item.getListing() == null ? null : (Listing) Hibernate.unproxy(item.getListing());
            return new Line(item.getId(), item.getPosition(), item.getVisitDate(), listing);
        }
    }

    /** Budget en MAD. */
    public static Result compute(BigDecimal budget, LocalDate start, LocalDate end, Integer travelerCount,
                                 List<ItineraryItem> items) {
        return compute(budget, start, end, travelerCount, items, MoneyConverter.MAD);
    }

    /**
     * @param budgetMad budget stocké, en MAD (null : dépenses seulement)
     * @param money     devise d'affichage et taux figé de l'itinéraire
     */
    public static Result compute(BigDecimal budgetMad, LocalDate start, LocalDate end, Integer travelerCount,
                                 List<ItineraryItem> items, MoneyConverter money) {
        return computeLines(budgetMad, start, end, travelerCount, items.stream().map(Line::of).toList(), money);
    }

    /** Même calcul pour des étapes provisoires (plan de l'assistant IA avant enregistrement). */
    public static Result computeLines(BigDecimal budgetMad, LocalDate start, LocalDate end, Integer travelerCount,
                                      List<Line> lines, MoneyConverter money) {
        return new Computation(budgetMad, start, end, travelerCount, lines, money).run();
    }

    /** Montants arrondis au centime. */
    static BigDecimal cents(BigDecimal amount) {
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    /**
     * Partage d'un montant en {@code parts} parts au centime : chaque part vaut le quotient tronqué, la dernière
     * reçoit le reste ; la somme vaut exactement le montant.
     */
    static List<BigDecimal> split(BigDecimal amount, int parts) {
        List<BigDecimal> shares = new ArrayList<>();
        if (parts <= 0) {
            return shares;
        }
        BigDecimal base = amount.divide(BigDecimal.valueOf(parts), 2, RoundingMode.DOWN);
        for (int i = 0; i < parts - 1; i++) {
            shares.add(base);
        }
        shares.add(cents(amount.subtract(base.multiply(BigDecimal.valueOf(parts - 1L)))));
        return shares;
    }

    /** Enveloppes prévues d'un budget : 40 %, 30 %, et le reste pour que la somme soit exacte. */
    static Map<BudgetCategory, BigDecimal> envelopes(BigDecimal budget) {
        BigDecimal total = cents(budget);
        BigDecimal accommodation = cents(total.multiply(ACCOMMODATION_SHARE));
        BigDecimal food = cents(total.multiply(FOOD_SHARE));
        Map<BudgetCategory, BigDecimal> planned = new EnumMap<>(BudgetCategory.class);
        planned.put(BudgetCategory.ACCOMMODATION, accommodation);
        planned.put(BudgetCategory.FOOD, food);
        planned.put(BudgetCategory.TRANSPORT_AND_VISITS, total.subtract(accommodation).subtract(food));
        return planned;
    }

    private static Map<BudgetCategory, BigDecimal> zeros() {
        Map<BudgetCategory, BigDecimal> amounts = new EnumMap<>(BudgetCategory.class);
        for (BudgetCategory category : BudgetCategory.values()) {
            amounts.put(category, BigDecimal.ZERO.setScale(2));
        }
        return amounts;
    }

    private static BudgetAmounts amounts(Map<BudgetCategory, BigDecimal> byCategory) {
        BigDecimal accommodation = cents(byCategory.get(BudgetCategory.ACCOMMODATION));
        BigDecimal food = cents(byCategory.get(BudgetCategory.FOOD));
        BigDecimal transport = cents(byCategory.get(BudgetCategory.TRANSPORT_AND_VISITS));
        return new BudgetAmounts(accommodation, food, transport, accommodation.add(food).add(transport));
    }

    private static String day(LocalDate date) {
        return date.format(DAY);
    }

    /** État d'un calcul. */
    private static final class Computation {

        private final MoneyConverter money;
        private final BigDecimal budget;
        private final LocalDate start;
        private final int travelers;
        private final List<Line> items;
        /** Dates du séjour, vides si une date manque. */
        private final List<LocalDate> dates = new ArrayList<>();
        private final Map<LocalDate, Map<BudgetCategory, BigDecimal>> byDay = new LinkedHashMap<>();
        private final Map<BudgetCategory, BigDecimal> totals = zeros();
        private final Map<BudgetCategory, BigDecimal> unscheduled = zeros();
        private boolean hasUnscheduled;
        private int unknownPrices;
        private final List<String> warnings = new ArrayList<>();
        private final Map<Long, ItemCost> itemCosts = new HashMap<>();

        Computation(BigDecimal budgetMad, LocalDate start, LocalDate end, Integer travelerCount,
                    List<Line> items, MoneyConverter money) {
            this.money = money;
            this.budget = budgetMad == null ? null : money.fromMad(budgetMad);
            this.start = start;
            this.travelers = travelerCount == null || travelerCount < 1 ? 1 : travelerCount;
            this.items = items.stream()
                    .sorted(Comparator.comparingInt(Line::position)
                            .thenComparing(Line::key, Comparator.nullsLast(Comparator.naturalOrder())))
                    .toList();
            if (start != null && end != null && !end.isBefore(start)) {
                long count = ChronoUnit.DAYS.between(start, end) + 1;
                for (long i = 0; i < count; i++) {
                    LocalDate date = start.plusDays(i);
                    dates.add(date);
                    byDay.put(date, zeros());
                }
            }
        }

        private boolean dated() {
            return !dates.isEmpty();
        }

        private int nights() {
            return dated() ? dates.size() - 1 : 0;
        }

        Result run() {
            List<Line> datedAccommodations = new ArrayList<>();
            List<Line> undatedAccommodations = new ArrayList<>();
            for (Line item : items) {
                Listing listing = item.listing();
                if (listing == null) {
                    itemCosts.put(item.key(), ItemCost.NONE);
                } else if (CostEstimator.category(listing) == BudgetCategory.ACCOMMODATION) {
                    (dated() && item.visitDate() != null ? datedAccommodations : undatedAccommodations).add(item);
                } else {
                    addStep(item, listing);
                }
            }
            if (dated()) {
                assignNights(datedAccommodations);
            }
            oneNightEach(undatedAccommodations);
            if (unknownPrices > 0) {
                warnings.add(unknownPrices == 1
                        ? "1 prix non publié : l'estimation est incomplète."
                        : unknownPrices + " prix non publiés : l'estimation est incomplète.");
            }
            return new Result(breakdown(), itemCosts);
        }

        /** Restaurant, activité, événement : coût de l'étape le jour de sa date (ou « À planifier »). */
        private void addStep(Line item, Listing listing) {
            BudgetCategory category = CostEstimator.category(listing);
            BigDecimal unit = displayPrice(listing);
            if (unit == null) {
                unknownPrices++;
                itemCosts.put(item.key(), new ItemCost(category, null, null, null, true));
                return;
            }
            BigDecimal cost = cents(unit.multiply(BigDecimal.valueOf(CostEstimator.quantity(listing, travelers))));
            itemCosts.put(item.key(), new ItemCost(category, cost, unit, null, false));
            add(category, cost, item.visitDate());
        }

        /** Prix publié (MAD) converti dans la devise d'affichage, au centime ; null s'il n'est pas publié. */
        private BigDecimal displayPrice(Listing listing) {
            BigDecimal price = CostEstimator.unitPrice(listing);
            return price == null ? null : money.fromMad(price);
        }

        private void add(BudgetCategory category, BigDecimal amount, LocalDate date) {
            totals.merge(category, amount, BigDecimal::add);
            Map<BudgetCategory, BigDecimal> day = date == null ? null : byDay.get(date);
            if (day != null) {
                day.merge(category, amount, BigDecimal::add);
            } else {
                unscheduled.merge(category, amount, BigDecimal::add);
                hasUnscheduled = true;
            }
        }

        /** Règle R2 : chaque nuit prend l'hébergement daté du jour ou le dernier daté avant. */
        private void assignNights(List<Line> accommodations) {
            List<Line> ordered = accommodations.stream()
                    .sorted(Comparator.comparing(Line::visitDate).thenComparingInt(Line::position))
                    .toList();
            Map<Line, Integer> nights = new LinkedHashMap<>();
            ordered.forEach(item -> nights.put(item, 0));
            List<LocalDate> uncovered = new ArrayList<>();
            for (LocalDate night : dates.subList(0, nights())) {
                Line host = null;
                for (Line candidate : ordered) {
                    if (!candidate.visitDate().isAfter(night)) {
                        host = candidate;
                    }
                }
                if (host == null) {
                    uncovered.add(night);
                    continue;
                }
                nights.merge(host, 1, Integer::sum);
                BigDecimal price = displayPrice(host.listing());
                if (price != null) {
                    add(BudgetCategory.ACCOMMODATION, price, night);
                }
            }
            for (Map.Entry<Line, Integer> entry : nights.entrySet()) {
                Line item = entry.getKey();
                int count = entry.getValue();
                BigDecimal price = displayPrice(item.listing());
                if (price == null) {
                    if (count > 0) {
                        unknownPrices++;
                    }
                    itemCosts.put(item.key(), new ItemCost(BudgetCategory.ACCOMMODATION, null, null, count, true));
                } else {
                    itemCosts.put(item.key(), new ItemCost(BudgetCategory.ACCOMMODATION,
                            price.multiply(BigDecimal.valueOf(count)), price, count, false));
                }
                if (count == 0 && item.visitDate().equals(dates.getLast())) {
                    warnings.add("« %s » est placé le dernier jour : aucune nuit comptée."
                            .formatted(item.listing().getName()));
                }
            }
            if (nights() > 0 && accommodations.isEmpty()) {
                warnings.add(nights() == 1
                        ? "Aucun hébergement daté : la nuit du séjour n'est pas estimée."
                        : "Aucun hébergement daté : les %d nuits du séjour ne sont pas estimées.".formatted(nights()));
            } else if (!uncovered.isEmpty()) {
                String listed = uncovered.stream().limit(MAX_LISTED_DATES).map(BudgetCalculator::day)
                        .collect(Collectors.joining(", "))
                        + (uncovered.size() > MAX_LISTED_DATES ? "…" : "");
                warnings.add(uncovered.size() == 1
                        ? "1 nuit sans hébergement (" + listed + ") : non estimée."
                        : uncovered.size() + " nuits sans hébergement (" + listed + ") : non estimées.");
            }
        }

        /** Sans dates (ou hébergement sans date) : une nuit par étape, signalée. */
        private void oneNightEach(List<Line> accommodations) {
            for (Line item : accommodations) {
                BigDecimal price = displayPrice(item.listing());
                if (price == null) {
                    unknownPrices++;
                    itemCosts.put(item.key(), new ItemCost(BudgetCategory.ACCOMMODATION, null, null, 1, true));
                } else {
                    itemCosts.put(item.key(), new ItemCost(BudgetCategory.ACCOMMODATION, price, price, 1, false));
                    add(BudgetCategory.ACCOMMODATION, price, dated() ? item.visitDate() : null);
                }
                if (dated()) {
                    warnings.add("« %s » n'a pas de date : compté pour une nuit, dans « À planifier »."
                            .formatted(item.listing().getName()));
                }
            }
            if (!dated() && !accommodations.isEmpty()) {
                warnings.add("Itinéraire sans dates : chaque étape d'hébergement compte une nuit.");
            }
        }

        private BudgetBreakdownResponse breakdown() {
            BudgetAmounts estimated = amounts(totals);
            Map<BudgetCategory, BigDecimal> planned = budget == null ? null : envelopes(budget);
            List<BudgetEnvelopeResponse> envelopes = new ArrayList<>();
            for (BudgetCategory category : BudgetCategory.values()) {
                BigDecimal spent = cents(totals.get(category));
                BigDecimal plan = planned == null ? null : planned.get(category);
                BigDecimal remaining = plan == null ? null : plan.subtract(spent);
                envelopes.add(new BudgetEnvelopeResponse(category, category.sharePercent(), plan, spent, remaining,
                        remaining != null && remaining.signum() < 0,
                        category == BudgetCategory.TRANSPORT_AND_VISITS));
            }
            BigDecimal remaining = budget == null ? null : budget.subtract(estimated.total());
            return new BudgetBreakdownResponse(money.currency().name(), budget, estimated.total(), remaining,
                    remaining != null && remaining.signum() < 0, unknownPrices == 0, unknownPrices, travelers,
                    dated() ? dates.size() : null, dated() ? nights() : null,
                    budget == null || !dated() ? null : budget.divide(BigDecimal.valueOf(dates.size()), 2,
                            RoundingMode.HALF_UP),
                    envelopes, daily(planned), hasUnscheduled ? amounts(unscheduled) : null, List.copyOf(warnings));
        }

        private List<BudgetDayResponse> daily(Map<BudgetCategory, BigDecimal> planned) {
            List<BudgetDayResponse> days = new ArrayList<>();
            if (!dated()) {
                return days;
            }
            List<BigDecimal> lodging = planned == null ? null : split(planned.get(BudgetCategory.ACCOMMODATION), nights());
            List<BigDecimal> food = planned == null ? null : split(planned.get(BudgetCategory.FOOD), dates.size());
            List<BigDecimal> visits = planned == null ? null
                    : split(planned.get(BudgetCategory.TRANSPORT_AND_VISITS), dates.size());
            for (int i = 0; i < dates.size(); i++) {
                LocalDate date = dates.get(i);
                BudgetAmounts spent = amounts(byDay.get(date));
                BudgetAmounts plan = null;
                if (planned != null) {
                    Map<BudgetCategory, BigDecimal> share = new EnumMap<>(BudgetCategory.class);
                    share.put(BudgetCategory.ACCOMMODATION, i < lodging.size() ? lodging.get(i) : BigDecimal.ZERO);
                    share.put(BudgetCategory.FOOD, food.get(i));
                    share.put(BudgetCategory.TRANSPORT_AND_VISITS, visits.get(i));
                    plan = amounts(share);
                }
                days.add(new BudgetDayResponse(i + 1, date, plan, spent,
                        plan != null && spent.total().compareTo(plan.total()) > 0));
            }
            return days;
        }
    }
}
