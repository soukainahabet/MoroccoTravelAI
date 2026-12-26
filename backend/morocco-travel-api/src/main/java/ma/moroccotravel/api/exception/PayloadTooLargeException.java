package ma.moroccotravel.api.exception;

/** Contenu envoyé trop volumineux (ex. image de plus de 5 Mo) : traduit en 413. */
public class PayloadTooLargeException extends BusinessException {
    public PayloadTooLargeException(String message) {
        super(message);
    }
}
