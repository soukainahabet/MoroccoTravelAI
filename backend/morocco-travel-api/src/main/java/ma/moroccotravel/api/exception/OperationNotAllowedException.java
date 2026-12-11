package ma.moroccotravel.api.exception;

/** Opération valide sur la forme mais interdite par une règle métier (ex. un admin qui se retire son propre rôle). */
public class OperationNotAllowedException extends BusinessException {

    public OperationNotAllowedException(String message) {
        super(message);
    }
}
