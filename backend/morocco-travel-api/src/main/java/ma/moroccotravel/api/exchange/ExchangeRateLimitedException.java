package ma.moroccotravel.api.exchange;

import ma.moroccotravel.api.exception.ExternalServiceException;

/** Le fournisseur limite les appels (HTTP 429) : aucun nouvel appel avant 20 minutes (règle du fournisseur). */
public class ExchangeRateLimitedException extends ExternalServiceException {
    public ExchangeRateLimitedException(String message) {
        super(message);
    }
}
