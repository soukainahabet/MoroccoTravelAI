package ma.moroccotravel.api.exception;

/** Classe mère des erreurs métier de l'application. */
public abstract class BusinessException extends RuntimeException {

    protected BusinessException(String message) {
        super(message);
    }
}
