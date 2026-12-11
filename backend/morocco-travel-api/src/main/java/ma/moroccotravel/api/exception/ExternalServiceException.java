package ma.moroccotravel.api.exception;

/** Service externe (ex. météo) indisponible, désactivé ou en erreur : traduit en 503. */
public class ExternalServiceException extends BusinessException {
    public ExternalServiceException(String message) {
        super(message);
    }
}
