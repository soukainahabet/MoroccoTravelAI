package ma.moroccotravel.api.exchange;

import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.exception.ExternalServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

/** Client ExchangeRate-API contre un serveur HTTP simulé : aucun appel réseau réel. */
class ExchangeRateClientTest {

    /** Forme de la réponse réelle du 20 décembre 2026 (taux réels, autres devises abrégées). */
    static final String BODY = """
            {
              "result": "success",
              "provider": "https://www.exchangerate-api.com",
              "documentation": "https://www.exchangerate-api.com/docs/free",
              "terms_of_use": "https://www.exchangerate-api.com/terms",
              "time_last_update_unix": 1797724951,
              "time_last_update_utc": "Sun, 20 Dec 2026 00:02:31 +0000",
              "time_next_update_unix": 1797812781,
              "time_next_update_utc": "Mon, 21 Dec 2026 00:26:21 +0000",
              "time_eol_unix": 0,
              "base_code": "MAD",
              "rates": {"MAD": 1, "AED": 0.355453, "EUR": 0.090582, "GBP": 0.07577, "IRR": 196213.592233,
                        "JPY": 15.1, "SAR": 0.362954, "USD": 0.096788}
            }
            """;

    private MockRestServiceServer server;
    private ExchangeRateClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://rates.test");
        server = MockRestServiceServer.bindTo(builder).build();
        client = new ExchangeRateClient(builder.build());
    }

    @Test
    void latestMadRates_readsTheRatesExactly_andTheProviderDates() {
        server.expect(requestTo("http://rates.test/v6/latest/MAD"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(BODY, MediaType.APPLICATION_JSON));

        ExchangeRateTable table = client.latestMadRates();

        assertThat(table.rates()).containsOnlyKeys(CurrencyCode.EUR, CurrencyCode.USD, CurrencyCode.GBP,
                CurrencyCode.SAR, CurrencyCode.AED);
        // Valeurs exactes, sans passer par un double.
        assertThat(table.rates().get(CurrencyCode.EUR)).isEqualTo(new BigDecimal("0.090582"));
        assertThat(table.rates().get(CurrencyCode.GBP)).isEqualTo(new BigDecimal("0.07577"));
        assertThat(table.rates().get(CurrencyCode.AED)).isEqualTo(new BigDecimal("0.355453"));
        assertThat(table.updatedAt()).isEqualTo(Instant.ofEpochSecond(1797724951L));
        assertThat(table.nextUpdateAt()).isEqualTo(Instant.ofEpochSecond(1797812781L));
        server.verify();
    }

    @Test
    void tooManyRequests_isReportedAsRateLimited() {
        server.expect(requestTo("http://rates.test/v6/latest/MAD")).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));

        assertThatThrownBy(() -> client.latestMadRates())
                .isInstanceOf(ExchangeRateLimitedException.class)
                .hasMessage("Taux de change momentanément indisponibles");
    }

    @Test
    void serverError_becomesExternalServiceException() {
        server.expect(requestTo("http://rates.test/v6/latest/MAD")).andRespond(withServerError());

        assertThatThrownBy(() -> client.latestMadRates())
                .isInstanceOf(ExternalServiceException.class)
                .isNotInstanceOf(ExchangeRateLimitedException.class);
    }

    @Test
    void errorResult_unreadableJson_wrongBase_missingOrAbsurdRate_areRejected() {
        String[] bodies = {
                "{\"result\":\"error\",\"error-type\":\"unsupported-code\"}",
                "not json",
                BODY.replace("\"base_code\": \"MAD\"", "\"base_code\": \"USD\""),
                BODY.replace("\"SAR\": 0.362954, ", ""),
                BODY.replace("\"USD\": 0.096788", "\"USD\": 1.2"),
                BODY.replace("\"EUR\": 0.090582", "\"EUR\": 0"),
                BODY.replace("\"time_next_update_unix\": 1797812781,", ""),
        };
        for (String body : bodies) {
            server.reset();
            server.expect(requestTo("http://rates.test/v6/latest/MAD")).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
            assertThatThrownBy(() -> client.latestMadRates()).as(body).isInstanceOf(ExternalServiceException.class);
        }
    }

    @Test
    void ratesWithMoreThanEightDecimals_areRoundedToTheStoredPrecision() {
        server.expect(requestTo("http://rates.test/v6/latest/MAD"))
                .andRespond(withSuccess(BODY.replace("0.090582", "0.0905821234567"), MediaType.APPLICATION_JSON));

        assertThat(client.latestMadRates().rates().get(CurrencyCode.EUR)).isEqualTo(new BigDecimal("0.09058212"));
    }
}
