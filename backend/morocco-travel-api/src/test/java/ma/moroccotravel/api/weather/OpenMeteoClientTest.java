package ma.moroccotravel.api.weather;

import ma.moroccotravel.api.exception.ExternalServiceException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

/** Client Open-Meteo contre un serveur HTTP simulé : aucun appel réseau réel. */
class OpenMeteoClientTest {

    private static final String BODY = """
            {
              "latitude": 31.62, "longitude": -7.99, "timezone": "Africa/Casablanca", "elevation": 466,
              "current": {"time": "2026-12-10T13:00", "interval": 900, "temperature_2m": 19.5,
                          "wind_speed_10m": 12.0, "weather_code": 1},
              "daily": {"time": ["2026-12-10", "2026-12-11"], "weather_code": [1, 61],
                        "temperature_2m_max": [21.0, 18.0], "temperature_2m_min": [9.0, 8.5],
                        "precipitation_probability_max": [0, 80]}
            }
            """;

    private MockRestServiceServer server;
    private OpenMeteoClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl("http://meteo.test");
        server = MockRestServiceServer.bindTo(builder).build();
        client = new OpenMeteoClient(builder.build(), 2);
    }

    @Test
    void forecast_sendsExpectedQuery_andParsesResponse() {
        server.expect(requestTo(startsWith("http://meteo.test/v1/forecast?")))
                .andExpect(method(HttpMethod.GET))
                .andExpect(queryParam("latitude", "31.6258"))
                .andExpect(queryParam("longitude", "-7.9891"))
                .andExpect(queryParam("forecast_days", "2"))
                .andExpect(queryParam("timezone", "auto"))
                .andRespond(withSuccess(BODY, MediaType.APPLICATION_JSON));

        OpenMeteoForecast forecast = client.forecast(31.6258, -7.9891);

        assertThat(forecast.timezone()).isEqualTo("Africa/Casablanca");
        assertThat(forecast.current().temperature()).isEqualTo(19.5);
        assertThat(forecast.current().weatherCode()).isEqualTo(1);
        assertThat(forecast.daily().time()).containsExactly("2026-12-10", "2026-12-11");
        assertThat(forecast.daily().precipitationProbabilityMax()).containsExactly(0, 80);
        server.verify();
    }

    @Test
    void providerError_becomesExternalServiceException() {
        server.expect(requestTo(startsWith("http://meteo.test/v1/forecast"))).andRespond(withServerError());

        assertThatThrownBy(() -> client.forecast(31.6, -7.9))
                .isInstanceOf(ExternalServiceException.class)
                .hasMessage("Service météo momentanément indisponible");
    }

    @Test
    void coordinates_useDecimalPoint_whateverTheLocale() {
        assertThat(OpenMeteoClient.format(-7.98914)).isEqualTo("-7.9891");
    }
}
