package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.BudgetCategory;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.EventCategory;
import ma.moroccotravel.api.entity.Restaurant;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

/** Seule règle de prix : prix publiés, par nuit pour le groupe ou par personne × voyageurs. */
class CostEstimatorTest {

    @Test
    void accommodation_isPricedPerNight_forTheWholeGroup() {
        Accommodation riad = Fixtures.accommodation(1L);
        riad.setPricePerNight(new BigDecimal("900.00"));

        assertThat(CostEstimator.category(riad)).isEqualTo(BudgetCategory.ACCOMMODATION);
        assertThat(CostEstimator.unitPrice(riad)).isEqualByComparingTo("900.00");
        assertThat(CostEstimator.groupCost(riad, 5)).isEqualByComparingTo("900.00");
    }

    @Test
    void restaurantActivityAndEvent_arePricedPerPerson() {
        Restaurant restaurant = Fixtures.restaurant(2L);
        restaurant.setAveragePrice(new BigDecimal("150.00"));
        Activity activity = Fixtures.activity(3L);
        activity.setPrice(new BigDecimal("400.00"));
        Event event = new Event();
        event.setEventCategory(EventCategory.FESTIVAL);
        event.setStartDate(LocalDate.of(2027, 3, 1));
        event.setEndDate(LocalDate.of(2027, 3, 10)); // plusieurs jours : compté une fois par étape
        event.setPrice(new BigDecimal("80.00"));

        assertThat(CostEstimator.category(restaurant)).isEqualTo(BudgetCategory.FOOD);
        assertThat(CostEstimator.groupCost(restaurant, 2)).isEqualByComparingTo("300.00");
        assertThat(CostEstimator.category(activity)).isEqualTo(BudgetCategory.TRANSPORT_AND_VISITS);
        assertThat(CostEstimator.groupCost(activity, 3)).isEqualByComparingTo("1200.00");
        assertThat(CostEstimator.category(event)).isEqualTo(BudgetCategory.TRANSPORT_AND_VISITS);
        assertThat(CostEstimator.groupCost(event, 4)).isEqualByComparingTo("320.00");
    }

    @Test
    void unpublishedPrice_givesAnUnknownCost_neverAnInventedOne() {
        Restaurant restaurant = Fixtures.restaurant(2L);

        assertThat(CostEstimator.unitPrice(restaurant)).isNull();
        assertThat(CostEstimator.groupCost(restaurant, 2)).isNull();
    }

    @Test
    void freeService_costsZero() {
        Activity activity = Fixtures.activity(3L);
        activity.setPrice(BigDecimal.ZERO);

        assertThat(CostEstimator.groupCost(activity, 4)).isEqualByComparingTo("0");
    }
}
