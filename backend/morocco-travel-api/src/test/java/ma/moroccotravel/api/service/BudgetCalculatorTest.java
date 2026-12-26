package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.BudgetAmounts;
import ma.moroccotravel.api.dto.BudgetBreakdownResponse;
import ma.moroccotravel.api.dto.BudgetCategory;
import ma.moroccotravel.api.dto.BudgetDayResponse;
import ma.moroccotravel.api.dto.BudgetEnvelopeResponse;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.ItineraryItem;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.Restaurant;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;

import static org.assertj.core.api.Assertions.assertThat;

/** Budget 40/30/30, nuits (R2), jours, « À planifier », arrondis, budgets absent ou nul. */
class BudgetCalculatorTest {

    private static final LocalDate D1 = LocalDate.of(2027, 3, 1);

    private final List<ItineraryItem> items = new ArrayList<>();
    private long nextId = 100;

    private ItineraryItem step(Listing listing, LocalDate date) {
        ItineraryItem item = new ItineraryItem();
        item.setId(nextId++);
        item.setPosition(items.size());
        item.setListing(listing);
        item.setDestination(listing == null ? Fixtures.destination(1L) : null);
        item.setVisitDate(date);
        items.add(item);
        return item;
    }

    private static Accommodation riad(String price) {
        Accommodation riad = Fixtures.accommodation(1L);
        riad.setName("Riad Yasmine");
        riad.setPricePerNight(price == null ? null : new BigDecimal(price));
        return riad;
    }

    private static Restaurant restaurant(String averagePrice) {
        Restaurant restaurant = Fixtures.restaurant(2L);
        restaurant.setAveragePrice(averagePrice == null ? null : new BigDecimal(averagePrice));
        return restaurant;
    }

    private static Activity activity(String price) {
        Activity activity = Fixtures.activity(3L);
        activity.setPrice(price == null ? null : new BigDecimal(price));
        return activity;
    }

    private BudgetCalculator.Result compute(String budget, LocalDate start, LocalDate end, Integer travelers) {
        return BudgetCalculator.compute(budget == null ? null : new BigDecimal(budget), start, end, travelers, items);
    }

    private static BudgetEnvelopeResponse envelope(BudgetBreakdownResponse b, BudgetCategory category) {
        return b.envelopes().stream().filter(e -> e.category() == category).findFirst().orElseThrow();
    }

    private static BigDecimal sum(List<BudgetDayResponse> days, Function<BudgetAmounts, BigDecimal> part) {
        return days.stream().map(d -> part.apply(d.planned())).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    // ---------- Enveloppes et arrondis ----------

    @Test
    void envelopes_are40_30_30_andAlwaysAddUpToTheBudget() {
        assertThat(BudgetCalculator.envelopes(new BigDecimal("10000")).values())
                .containsExactly(new BigDecimal("4000.00"), new BigDecimal("3000.00"), new BigDecimal("3000.00"));
        assertThat(BudgetCalculator.envelopes(new BigDecimal("999.99")).values())
                .containsExactly(new BigDecimal("400.00"), new BigDecimal("300.00"), new BigDecimal("299.99"));
        assertThat(BudgetCalculator.envelopes(new BigDecimal("0.01")).values())
                .containsExactly(new BigDecimal("0.00"), new BigDecimal("0.00"), new BigDecimal("0.01"));
    }

    @Test
    void split_givesTheRemainingCentsToTheLastPart() {
        assertThat(BudgetCalculator.split(new BigDecimal("4000.00"), 3))
                .containsExactly(new BigDecimal("1333.33"), new BigDecimal("1333.33"), new BigDecimal("1333.34"));
        assertThat(BudgetCalculator.split(new BigDecimal("0.05"), 7).stream().reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo("0.05");
        assertThat(BudgetCalculator.split(new BigDecimal("10.00"), 0)).isEmpty();
    }

    // ---------- Exemple de référence : couple, 4 jours (3 nuits), 10 000 MAD ----------

    @Test
    void referenceExample_inEuros_convertsEachPrice_thenKeepsEverySumExact() {
        ItineraryItem stay = step(riad("900.00"), D1);
        for (int day = 0; day < 4; day++) {
            step(restaurant("150.00"), D1.plusDays(day));
            step(restaurant("250.00"), D1.plusDays(day));
        }
        ItineraryItem quad = step(activity("400.00"), D1.plusDays(1));
        step(activity(null), D1.plusDays(2));
        MoneyConverter euros = new MoneyConverter(ma.moroccotravel.api.entity.CurrencyCode.EUR, new BigDecimal("0.090582"));

        BudgetCalculator.Result result = BudgetCalculator.compute(new BigDecimal("10000"), D1, D1.plusDays(3), 2,
                items, euros);
        BudgetBreakdownResponse b = result.breakdown();

        // 10 000 MAD → 905,82 EUR ; 900 MAD → 81,52 EUR la nuit ; 400 MAD → 36,23 EUR par personne.
        assertThat(b.currency()).isEqualTo("EUR");
        assertThat(b.budget()).isEqualTo(new BigDecimal("905.82"));
        assertThat(result.items().get(stay.getId()).unitPrice()).isEqualTo(new BigDecimal("81.52"));
        assertThat(result.items().get(stay.getId()).estimatedCost()).isEqualTo(new BigDecimal("244.56"));
        assertThat(result.items().get(quad.getId()).unitPrice()).isEqualTo(new BigDecimal("36.23"));
        assertThat(result.items().get(quad.getId()).estimatedCost()).isEqualTo(new BigDecimal("72.46"));
        assertThat(envelope(b, BudgetCategory.ACCOMMODATION).planned()).isEqualTo(new BigDecimal("362.33"));
        assertThat(envelope(b, BudgetCategory.FOOD).planned()).isEqualTo(new BigDecimal("271.75"));
        assertThat(envelope(b, BudgetCategory.TRANSPORT_AND_VISITS).planned()).isEqualTo(new BigDecimal("271.74"));
        assertThat(envelope(b, BudgetCategory.FOOD).estimated()).isEqualTo(new BigDecimal("289.92"));
        assertThat(envelope(b, BudgetCategory.FOOD).remaining()).isEqualTo(new BigDecimal("-18.17"));
        assertThat(b.estimatedSpent()).isEqualTo(new BigDecimal("606.94"));
        assertThat(b.remaining()).isEqualTo(new BigDecimal("298.88"));
        assertThat(b.complete()).isFalse();

        // Sommes exactes dans la devise : étapes = dépenses ; jours = enveloppes ; enveloppes = budget.
        BigDecimal steps = result.items().values().stream().map(BudgetCalculator.ItemCost::estimatedCost)
                .filter(java.util.Objects::nonNull).reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(steps).isEqualByComparingTo(b.estimatedSpent());
        assertThat(sum(b.daily(), BudgetAmounts::accommodation)).isEqualByComparingTo("362.33");
        assertThat(sum(b.daily(), BudgetAmounts::food)).isEqualByComparingTo("271.75");
        assertThat(sum(b.daily(), BudgetAmounts::total)).isEqualByComparingTo("905.82");
        assertThat(b.daily().stream().map(d -> d.estimated().total()).reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo("606.94");
    }

    @Test
    void inMad_theUnitPriceOfEachStepIsThePublishedPrice() {
        ItineraryItem lunch = step(restaurant("150.00"), D1);
        ItineraryItem unknown = step(activity(null), D1);

        BudgetCalculator.Result result = compute("1000", D1, D1, 3);

        assertThat(result.breakdown().currency()).isEqualTo("MAD");
        assertThat(result.items().get(lunch.getId()).unitPrice()).isEqualTo(new BigDecimal("150.00"));
        assertThat(result.items().get(lunch.getId()).estimatedCost()).isEqualTo(new BigDecimal("450.00"));
        assertThat(result.items().get(unknown.getId()).unitPrice()).isNull();
    }

    @Test
    void referenceExample_coupleFourDays() {
        ItineraryItem stay = step(riad("900.00"), D1); // ajouté une fois, le jour 1
        for (int day = 0; day < 4; day++) {
            step(restaurant("150.00"), D1.plusDays(day));
            step(restaurant("250.00"), D1.plusDays(day));
        }
        ItineraryItem quad = step(activity("400.00"), D1.plusDays(1));
        ItineraryItem museum = step(activity(null), D1.plusDays(2));

        BudgetCalculator.Result result = compute("10000", D1, D1.plusDays(3), 2);
        BudgetBreakdownResponse b = result.breakdown();

        assertThat(result.items().get(stay.getId()).nightsCounted()).isEqualTo(3);
        assertThat(result.items().get(stay.getId()).estimatedCost()).isEqualByComparingTo("2700.00");
        assertThat(result.items().get(quad.getId()).estimatedCost()).isEqualByComparingTo("800.00");
        assertThat(result.items().get(museum.getId()).priceUnknown()).isTrue();

        BudgetEnvelopeResponse lodging = envelope(b, BudgetCategory.ACCOMMODATION);
        BudgetEnvelopeResponse food = envelope(b, BudgetCategory.FOOD);
        BudgetEnvelopeResponse visits = envelope(b, BudgetCategory.TRANSPORT_AND_VISITS);
        assertThat(lodging.planned()).isEqualByComparingTo("4000.00");
        assertThat(lodging.estimated()).isEqualByComparingTo("2700.00");
        assertThat(lodging.remaining()).isEqualByComparingTo("1300.00");
        assertThat(food.estimated()).isEqualByComparingTo("3200.00");
        assertThat(food.remaining()).isEqualByComparingTo("-200.00");
        assertThat(food.over()).isTrue();
        assertThat(visits.estimated()).isEqualByComparingTo("800.00");
        assertThat(visits.remaining()).isEqualByComparingTo("2200.00");
        assertThat(visits.includesTransportProvision()).isTrue();
        assertThat(lodging.includesTransportProvision()).isFalse();

        // Une enveloppe dépassée sans dépassement global ; reste global = majorant (prix inconnu).
        assertThat(b.estimatedSpent()).isEqualByComparingTo("6700.00");
        assertThat(b.remaining()).isEqualByComparingTo("3300.00");
        assertThat(b.overBudget()).isFalse();
        assertThat(b.complete()).isFalse();
        assertThat(b.unknownPriceCount()).isEqualTo(1);
        assertThat(b.warnings()).contains("1 prix non publié : l'estimation est incomplète.");
        assertThat(b.currency()).isEqualTo("MAD");
        assertThat(b.dayCount()).isEqualTo(4);
        assertThat(b.nightCount()).isEqualTo(3);
        assertThat(b.dailyAverage()).isEqualByComparingTo("2500.00");

        // Jours : hébergement ÷ 3 nuits, restauration et visites ÷ 4 jours, sommes exactes.
        List<BudgetDayResponse> days = b.daily();
        assertThat(days).extracting(d -> d.planned().accommodation())
                .containsExactly(new BigDecimal("1333.33"), new BigDecimal("1333.33"), new BigDecimal("1333.34"),
                        new BigDecimal("0.00"));
        assertThat(sum(days, BudgetAmounts::accommodation)).isEqualByComparingTo("4000.00");
        assertThat(sum(days, BudgetAmounts::food)).isEqualByComparingTo("3000.00");
        assertThat(sum(days, BudgetAmounts::transportAndVisits)).isEqualByComparingTo("3000.00");
        assertThat(sum(days, BudgetAmounts::total)).isEqualByComparingTo("10000.00");
        assertThat(days).extracting(d -> d.estimated().accommodation())
                .containsExactly(new BigDecimal("900.00"), new BigDecimal("900.00"), new BigDecimal("900.00"),
                        new BigDecimal("0.00"));
        assertThat(days.get(1).estimated().total()).isEqualByComparingTo("2500.00"); // 900 + 800 + 800
        assertThat(days.get(1).planned().total()).isEqualByComparingTo("2833.33");
        assertThat(days.get(1).over()).isFalse();
        assertThat(b.unscheduled()).isNull();
    }

    // ---------- Nuits (R2) ----------

    @Test
    void nights_useTheAccommodationOfTheDay_orTheLastOneBefore() {
        Accommodation first = riad("500.00");
        Accommodation second = Fixtures.accommodation(9L);
        second.setPricePerNight(new BigDecimal("1200.00"));
        ItineraryItem a = step(first, D1);
        ItineraryItem b = step(second, D1.plusDays(2));

        BudgetCalculator.Result result = compute("20000", D1, D1.plusDays(4), 2); // 5 jours, 4 nuits

        assertThat(result.items().get(a.getId()).nightsCounted()).isEqualTo(2);
        assertThat(result.items().get(a.getId()).estimatedCost()).isEqualByComparingTo("1000.00");
        assertThat(result.items().get(b.getId()).nightsCounted()).isEqualTo(2);
        assertThat(result.items().get(b.getId()).estimatedCost()).isEqualByComparingTo("2400.00");
        assertThat(result.breakdown().daily()).extracting(d -> d.estimated().accommodation())
                .containsExactly(new BigDecimal("500.00"), new BigDecimal("500.00"), new BigDecimal("1200.00"),
                        new BigDecimal("1200.00"), new BigDecimal("0.00"));
        assertThat(result.breakdown().warnings()).isEmpty();
    }

    @Test
    void accommodationOfTheLastDay_countsNoNight() {
        ItineraryItem last = step(riad("900.00"), D1.plusDays(2));

        BudgetCalculator.Result result = compute("6000", D1, D1.plusDays(2), 2);

        assertThat(result.items().get(last.getId()).nightsCounted()).isZero();
        assertThat(result.items().get(last.getId()).estimatedCost()).isEqualByComparingTo("0");
        assertThat(result.breakdown().warnings()).contains(
                "« Riad Yasmine » est placé le dernier jour : aucune nuit comptée.",
                "2 nuits sans hébergement (1 mars, 2 mars) : non estimées.");
    }

    @Test
    void nightsBeforeTheFirstAccommodation_areNotEstimated_andSignalled() {
        ItineraryItem late = step(riad("900.00"), D1.plusDays(2));

        BudgetCalculator.Result result = compute("6000", D1, D1.plusDays(3), 1); // nuits du 1, 2 et 3 mars

        assertThat(result.items().get(late.getId()).nightsCounted()).isEqualTo(1);
        assertThat(result.breakdown().warnings()).containsExactly("2 nuits sans hébergement (1 mars, 2 mars) : non estimées.");
    }

    @Test
    void tripWithoutAccommodation_saysItsNightsAreNotEstimated() {
        step(restaurant("100.00"), D1);

        BudgetBreakdownResponse b = compute("3000", D1, D1.plusDays(3), 1).breakdown();

        assertThat(envelope(b, BudgetCategory.ACCOMMODATION).estimated()).isEqualByComparingTo("0");
        assertThat(envelope(b, BudgetCategory.ACCOMMODATION).remaining()).isEqualByComparingTo("1200.00");
        assertThat(b.warnings()).containsExactly("Aucun hébergement daté : les 3 nuits du séjour ne sont pas estimées.");
    }

    @Test
    void accommodationWithUnknownPrice_countsItsNights_butNoAmount() {
        ItineraryItem stay = step(riad(null), D1);

        BudgetCalculator.Result result = compute("3000", D1, D1.plusDays(2), 2);

        assertThat(result.items().get(stay.getId()).nightsCounted()).isEqualTo(2);
        assertThat(result.items().get(stay.getId()).estimatedCost()).isNull();
        assertThat(result.items().get(stay.getId()).priceUnknown()).isTrue();
        assertThat(result.breakdown().unknownPriceCount()).isEqualTo(1);
        assertThat(result.breakdown().complete()).isFalse();
    }

    // ---------- Durées ----------

    @Test
    void oneDayTrip_keeps40_30_30_withoutAnyNight() {
        step(riad("900.00"), D1);

        BudgetBreakdownResponse b = compute("1000", D1, D1, 2).breakdown();

        assertThat(b.nightCount()).isZero();
        assertThat(envelope(b, BudgetCategory.ACCOMMODATION).planned()).isEqualByComparingTo("400.00");
        assertThat(envelope(b, BudgetCategory.ACCOMMODATION).remaining()).isEqualByComparingTo("400.00");
        assertThat(b.daily()).singleElement().satisfies(day -> {
            assertThat(day.planned().accommodation()).isEqualByComparingTo("0");
            assertThat(day.planned().food()).isEqualByComparingTo("300.00");
            assertThat(day.planned().transportAndVisits()).isEqualByComparingTo("300.00");
        });
    }

    @Test
    void fourteenDayTrip_splitsThirteenNightsAndFourteenDaysExactly() {
        step(riad("450.00"), D1);

        BudgetBreakdownResponse b = compute("12345.67", D1, D1.plusDays(13), 3).breakdown();

        assertThat(b.daily()).hasSize(14);
        assertThat(b.nightCount()).isEqualTo(13);
        assertThat(envelope(b, BudgetCategory.ACCOMMODATION).estimated()).isEqualByComparingTo("5850.00");
        assertThat(sum(b.daily(), BudgetAmounts::accommodation))
                .isEqualByComparingTo(envelope(b, BudgetCategory.ACCOMMODATION).planned());
        assertThat(sum(b.daily(), BudgetAmounts::food)).isEqualByComparingTo(envelope(b, BudgetCategory.FOOD).planned());
        assertThat(sum(b.daily(), BudgetAmounts::transportAndVisits))
                .isEqualByComparingTo(envelope(b, BudgetCategory.TRANSPORT_AND_VISITS).planned());
        assertThat(sum(b.daily(), BudgetAmounts::total)).isEqualByComparingTo("12345.67");
        assertThat(b.daily().getLast().planned().accommodation()).isEqualByComparingTo("0");
    }

    // ---------- Sans dates, étapes sans date ----------

    @Test
    void itineraryWithoutDates_countsOneNightPerAccommodationStep_withAWarning() {
        ItineraryItem stay = step(riad("900.00"), null);
        step(riad("900.00"), null);
        step(restaurant("100.00"), null);

        BudgetCalculator.Result result = compute("5000", null, null, 2);
        BudgetBreakdownResponse b = result.breakdown();

        assertThat(result.items().get(stay.getId()).nightsCounted()).isEqualTo(1);
        assertThat(envelope(b, BudgetCategory.ACCOMMODATION).estimated()).isEqualByComparingTo("1800.00");
        assertThat(b.dayCount()).isNull();
        assertThat(b.nightCount()).isNull();
        assertThat(b.dailyAverage()).isNull();
        assertThat(b.daily()).isEmpty();
        assertThat(b.unscheduled().total()).isEqualByComparingTo("2000.00");
        assertThat(b.warnings()).containsExactly("Itinéraire sans dates : chaque étape d'hébergement compte une nuit.");
    }

    @Test
    void undatedSteps_countInTheEnvelopes_butGoToUnscheduled() {
        step(riad("900.00"), D1);
        step(restaurant("100.00"), null);
        step(riad("300.00"), null);

        BudgetBreakdownResponse b = compute("5000", D1, D1.plusDays(1), 2).breakdown();

        assertThat(b.unscheduled().food()).isEqualByComparingTo("200.00");
        assertThat(b.unscheduled().accommodation()).isEqualByComparingTo("300.00");
        assertThat(envelope(b, BudgetCategory.FOOD).estimated()).isEqualByComparingTo("200.00");
        assertThat(envelope(b, BudgetCategory.ACCOMMODATION).estimated()).isEqualByComparingTo("1200.00");
        assertThat(b.daily().stream().map(d -> d.estimated().total()).reduce(BigDecimal.ZERO, BigDecimal::add)
                .add(b.unscheduled().total())).isEqualByComparingTo(b.estimatedSpent());
        assertThat(b.warnings()).containsExactly(
                "« Riad Yasmine » n'a pas de date : compté pour une nuit, dans « À planifier ».");
    }

    // ---------- Budget absent ou nul ----------

    @Test
    void withoutBudget_onlyEstimatedSpendingIsGiven() {
        step(restaurant("100.00"), D1);

        BudgetBreakdownResponse b = compute(null, D1, D1.plusDays(1), 2).breakdown();

        assertThat(b.budget()).isNull();
        assertThat(b.remaining()).isNull();
        assertThat(b.overBudget()).isFalse();
        assertThat(b.dailyAverage()).isNull();
        assertThat(b.estimatedSpent()).isEqualByComparingTo("200.00");
        assertThat(b.envelopes()).allSatisfy(e -> {
            assertThat(e.planned()).isNull();
            assertThat(e.remaining()).isNull();
            assertThat(e.over()).isFalse();
        });
        assertThat(b.daily()).allSatisfy(d -> {
            assertThat(d.planned()).isNull();
            assertThat(d.over()).isFalse();
        });
    }

    @Test
    void zeroBudget_isValid_andAnyEstimatedSpendingIsAnOverrun() {
        BudgetBreakdownResponse empty = compute("0", D1, D1, 1).breakdown();
        assertThat(empty.overBudget()).isFalse();
        assertThat(empty.envelopes()).allSatisfy(e -> assertThat(e.planned()).isEqualByComparingTo("0"));

        step(activity("50.00"), D1);
        BudgetBreakdownResponse spent = compute("0", D1, D1, 1).breakdown();
        assertThat(spent.overBudget()).isTrue();
        assertThat(spent.remaining()).isEqualByComparingTo("-50.00");
        assertThat(envelope(spent, BudgetCategory.TRANSPORT_AND_VISITS).over()).isTrue();
        assertThat(spent.daily().getFirst().over()).isTrue();
    }

    @Test
    void globalOverrun_isReported() {
        step(activity("3000.00"), D1);

        BudgetBreakdownResponse b = compute("1000", D1, D1, 1).breakdown();

        assertThat(b.overBudget()).isTrue();
        assertThat(b.remaining()).isEqualByComparingTo("-2000.00");
    }

    // ---------- Voyageurs, événements, destinations ----------

    @Test
    void travelers_multiplyPerPersonPrices_notNightlyPrices_andDefaultToOne() {
        step(riad("900.00"), D1);
        step(restaurant("150.00"), D1);

        BudgetBreakdownResponse twenty = compute("100000", D1, D1.plusDays(1), 20).breakdown();
        assertThat(envelope(twenty, BudgetCategory.ACCOMMODATION).estimated()).isEqualByComparingTo("900.00");
        assertThat(envelope(twenty, BudgetCategory.FOOD).estimated()).isEqualByComparingTo("3000.00");
        assertThat(twenty.travelers()).isEqualTo(20);

        BudgetBreakdownResponse unknown = compute("100000", D1, D1.plusDays(1), null).breakdown();
        assertThat(unknown.travelers()).isEqualTo(1);
        assertThat(envelope(unknown, BudgetCategory.FOOD).estimated()).isEqualByComparingTo("150.00");
    }

    @Test
    void multiDayEvent_isCountedOncePerStep() {
        Event festival = new Event();
        festival.setName("Festival");
        festival.setEventCategory(EventCategory.FESTIVAL);
        festival.setStartDate(D1);
        festival.setEndDate(D1.plusDays(5));
        festival.setPrice(new BigDecimal("80.00"));
        festival.setDestination(Fixtures.destination(1L));
        step(festival, D1);

        BudgetBreakdownResponse b = compute("5000", D1, D1.plusDays(2), 2).breakdown();

        assertThat(envelope(b, BudgetCategory.TRANSPORT_AND_VISITS).estimated()).isEqualByComparingTo("160.00");
    }

    @Test
    void destinationStep_hasNoCost_andNoCategory() {
        ItineraryItem visit = step(null, D1);

        BudgetCalculator.Result result = compute("1000", D1, D1, 1);

        assertThat(result.items().get(visit.getId())).isEqualTo(BudgetCalculator.ItemCost.NONE);
        assertThat(result.breakdown().estimatedSpent()).isEqualByComparingTo("0");
        assertThat(result.breakdown().complete()).isTrue();
        assertThat(result.breakdown().warnings()).isEmpty();
    }
}
