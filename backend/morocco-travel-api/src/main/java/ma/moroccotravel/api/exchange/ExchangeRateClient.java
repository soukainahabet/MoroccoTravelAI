package ma.moroccotravel.api.exchange;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import ma.moroccotravel.api.entity.CurrencyCode;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.service.MoneyConverter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.EnumMap;
import java.util.Map;

/**
 * Client HTTP d'ExchangeRate-API Open Access ({@code GET /v6/latest/MAD}, sans clé) : un seul appel donne les taux
 * de toutes les devises prises en charge. Toute erreur (délai dépassé, 4xx/5xx, {@code result: error}, JSON
 * illisible, devise manquante, taux hors limites) devient une {@link ExternalServiceException} : l'API répond 503
 * sans détail technique ; une réponse 429 devient une {@link ExchangeRateLimitedException}.
 */
public class ExchangeRateClient {

    private static final Logger log = LoggerFactory.getLogger(ExchangeRateClient.class);
    static final String BASE = "MAD";
    /** Précision de la colonne {@code itineraries.exchange_rate} (decimal(18,8)). */
    static final int RATE_SCALE = 8;
    private static final String UNAVAILABLE = "Taux de change momentanément indisponibles";

    private final RestClient restClient;

    /** @param restClient client déjà configuré (URL de base, délais) */
    public ExchangeRateClient(RestClient restClient) {
        this.restClient = restClient;
    }

    public ExchangeRateTable latestMadRates() {
        LatestResponse response;
        try {
            response = restClient.get()
                    .uri("/v6/latest/{base}", BASE)
                    .retrieve()
                    .body(LatestResponse.class);
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().isSameCodeAs(HttpStatus.TOO_MANY_REQUESTS)) {
                log.warn("ExchangeRate-API : appels limités (429)");
                throw new ExchangeRateLimitedException(UNAVAILABLE);
            }
            log.warn("ExchangeRate-API en échec : HTTP {}", ex.getStatusCode().value());
            throw new ExternalServiceException(UNAVAILABLE);
        } catch (RestClientException ex) {
            log.warn("ExchangeRate-API en échec : {}", ex.getClass().getSimpleName());
            throw new ExternalServiceException(UNAVAILABLE);
        }
        return toTable(response);
    }

    static ExchangeRateTable toTable(LatestResponse response) {
        if (response == null || !"success".equals(response.result())) {
            log.warn("ExchangeRate-API : réponse en erreur ({})", response == null ? "vide" : response.errorType());
            throw new ExternalServiceException(UNAVAILABLE);
        }
        if (!BASE.equals(response.baseCode()) || response.rates() == null
                || response.lastUpdate() == null || response.nextUpdate() == null) {
            log.warn("ExchangeRate-API : réponse incomplète");
            throw new ExternalServiceException(UNAVAILABLE);
        }
        if (response.endOfLife() != null && response.endOfLife() > 0) {
            log.warn("ExchangeRate-API : fin de service annoncée pour {}", Instant.ofEpochSecond(response.endOfLife()));
        }
        Map<CurrencyCode, BigDecimal> rates = new EnumMap<>(CurrencyCode.class);
        for (CurrencyCode currency : CurrencyCode.values()) {
            if (currency == CurrencyCode.MAD) {
                continue;
            }
            BigDecimal rate = response.rates().get(currency.name());
            BigDecimal stored = rate == null ? null : rate.setScale(Math.min(rate.scale(), RATE_SCALE), RoundingMode.HALF_UP);
            if (!MoneyConverter.isUsableRate(stored)) {
                log.warn("ExchangeRate-API : taux {} absent ou hors limites ({})", currency, rate);
                throw new ExternalServiceException(UNAVAILABLE);
            }
            rates.put(currency, stored);
        }
        return new ExchangeRateTable(rates, Instant.ofEpochSecond(response.lastUpdate()),
                Instant.ofEpochSecond(response.nextUpdate()));
    }

    /** Sous-ensemble de la réponse du fournisseur (champs inconnus ignorés). */
    @JsonIgnoreProperties(ignoreUnknown = true)
    record LatestResponse(
            String result,
            @JsonProperty("error-type") String errorType,
            @JsonProperty("base_code") String baseCode,
            @JsonProperty("time_last_update_unix") Long lastUpdate,
            @JsonProperty("time_next_update_unix") Long nextUpdate,
            @JsonProperty("time_eol_unix") Long endOfLife,
            Map<String, BigDecimal> rates
    ) {
    }
}
