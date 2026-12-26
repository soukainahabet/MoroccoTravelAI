package ma.moroccotravel.api.exception;

/** Fichier dont le contenu réel (signature) n'est pas d'un type accepté : traduit en 415. */
public class UnsupportedFileTypeException extends BusinessException {
    public UnsupportedFileTypeException(String message) {
        super(message);
    }
}
