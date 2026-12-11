package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Event;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class ListingSpecificationsTest {

    @Test
    void escapeLike_neutralisesWildcards() {
        assertThat(ListingSpecifications.escapeLike("100%_riad\\")).isEqualTo("100\\%\\_riad\\\\");
    }

    @Test
    void absentCriteria_areIgnored() {
        assertThat(ListingSpecifications.<Event>nameContains("  ")).isNull();
        assertThat(ListingSpecifications.<Event>destinationIdEquals(null)).isNull();
        assertThat(ListingSpecifications.<Event, BigDecimal>attributeAtMost("price", null)).isNull();
    }
}
