package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.CurrencyCode;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Random;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MoneyConverterTest {

    /** Taux réels ExchangeRate-API du 20 décembre 2026 (1 MAD = taux × devise). */
    private static final Map<CurrencyCode, String> RATES = Map.of(
            CurrencyCode.EUR, "0.090582",
            CurrencyCode.USD, "0.096788",
            CurrencyCode.GBP, "0.07577",
            CurrencyCode.SAR, "0.362954",
            CurrencyCode.AED, "0.355453");

    private static MoneyConverter eur() {
        return new MoneyConverter(CurrencyCode.EUR, new BigDecimal("0.090582"));
    }

    @Test
    void converts_bothWays_toTheCent_roundingHalfUp() {
        // 1 000 EUR ÷ 0,090582 = 11 039,7209… → 11 039,72
        assertThat(eur().toMad(new BigDecimal("1000"))).isEqualTo(new BigDecimal("11039.72"));
        assertThat(eur().fromMad(new BigDecimal("11039.72"))).isEqualTo(new BigDecimal("1000.00"));
        // 900 MAD × 0,090582 = 81,5238 → 81,52
        assertThat(eur().fromMad(new BigDecimal("900"))).isEqualTo(new BigDecimal("81.52"));
        // 55 MAD × 0,090582 = 4,98201 → 4,98 ; 0,05 MAD → 0,0045291 → 0,00
        assertThat(eur().fromMad(new BigDecimal("55"))).isEqualTo(new BigDecimal("4.98"));
        assertThat(eur().fromMad(new BigDecimal("0.05"))).isEqualTo(new BigDecimal("0.00"));
        assertThat(eur().toMad(BigDecimal.ZERO)).isEqualTo(new BigDecimal("0.00"));
    }

    @Test
    void roundTrip_givesBackTheAmountTyped_forEverySupportedCurrency() {
        Random random = new Random(42);
        for (Map.Entry<CurrencyCode, String> entry : RATES.entrySet()) {
            MoneyConverter money = new MoneyConverter(entry.getKey(), new BigDecimal(entry.getValue()));
            for (int i = 0; i < 20_000; i++) {
                BigDecimal typed = BigDecimal.valueOf(random.nextLong(0, 100_000_000_00L), 2);
                assertThat(money.fromMad(money.toMad(typed))).as("%s %s", typed, entry.getKey()).isEqualTo(typed);
            }
            assertThat(money.fromMad(money.toMad(new BigDecimal("0.01")))).isEqualTo(new BigDecimal("0.01"));
        }
    }

    @Test
    void mad_isTheIdentity_toTheCent() {
        assertThat(MoneyConverter.MAD.isMad()).isTrue();
        assertThat(MoneyConverter.MAD.toMad(new BigDecimal("1200"))).isEqualTo(new BigDecimal("1200.00"));
        assertThat(MoneyConverter.MAD.fromMad(new BigDecimal("99.5"))).isEqualTo(new BigDecimal("99.50"));
    }

    @Test
    void refuses_aRateThatWouldBreakTheRoundTrip() {
        assertThatThrownBy(() -> new MoneyConverter(CurrencyCode.EUR, BigDecimal.ONE))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new MoneyConverter(CurrencyCode.USD, new BigDecimal("12.4")))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new MoneyConverter(CurrencyCode.GBP, BigDecimal.ZERO))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new MoneyConverter(CurrencyCode.MAD, new BigDecimal("0.5")))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(MoneyConverter.isUsableRate(new BigDecimal("0.99999999"))).isTrue();
        assertThat(MoneyConverter.isUsableRate(null)).isFalse();
    }
}
