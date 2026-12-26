package ma.moroccotravel.api.geo;

import ma.moroccotravel.api.exception.InvalidRequestException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Validation partagée des positions (météo à 2 décimales, lieux à proximité à 3). */
class GeoPositionsTest {

    private static final String OUTSIDE = "Hors du Maroc";

    @Test
    void validPosition_isRoundedToTheRequestedPrecision() {
        assertThat(GeoPositions.inMorocco(31.625849, -7.989137, 2, OUTSIDE)).isEqualTo(new GeoPoint(31.63, -7.99));
        assertThat(GeoPositions.inMorocco(31.625849, -7.989137, 3, OUTSIDE)).isEqualTo(new GeoPoint(31.626, -7.989));
    }

    @Test
    void missingCoordinate_isBadRequest() {
        assertThatThrownBy(() -> GeoPositions.inMorocco(null, -7.99, 3, OUTSIDE))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Les paramètres 'latitude' et 'longitude' sont obligatoires");
        assertThatThrownBy(() -> GeoPositions.inMorocco(31.63, null, 3, OUTSIDE))
                .isInstanceOf(InvalidRequestException.class);
    }

    @ParameterizedTest
    @CsvSource({"NaN, -7.99", "31.63, Infinity"})
    void nonFiniteCoordinate_isBadRequest(double latitude, double longitude) {
        assertThatThrownBy(() -> GeoPositions.inMorocco(latitude, longitude, 3, OUTSIDE))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("nombres finis");
    }

    @Test
    void outsideMorocco_usesTheCallerMessage() {
        assertThatThrownBy(() -> GeoPositions.inMorocco(48.86, 2.35, 3, OUTSIDE))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage(OUTSIDE);
    }

    @Test
    void boundsAreCheckedOnTheRoundedValue() {
        // 35.9996 → 36.000 (borne incluse) ; 36.0006 → 36.001 (hors borne) à 3 décimales.
        assertThat(GeoPositions.inMorocco(35.9996, -5.5, 3, OUTSIDE).latitude()).isEqualTo(36.0);
        assertThatThrownBy(() -> GeoPositions.inMorocco(36.0006, -5.5, 3, OUTSIDE))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void round_isHalfAwayFromZero() {
        assertThat(GeoPositions.round(31.6255, 3)).isEqualTo(31.626);
        assertThat(GeoPositions.round(-7.9895, 3)).isEqualTo(-7.99);
        assertThat(GeoPositions.round(-7.985, 2)).isEqualTo(-7.99);
    }
}
