package ma.moroccotravel.api.exception;

/** Requête syntaxiquement correcte mais avec des paramètres non acceptés (ex. champ de tri inconnu). */
public class InvalidRequestException extends BusinessException {

    public InvalidRequestException(String message) {
        super(message);
    }
}
