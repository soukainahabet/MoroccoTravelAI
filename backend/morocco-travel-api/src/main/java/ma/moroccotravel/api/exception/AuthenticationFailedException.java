package ma.moroccotravel.api.exception;

/** Identifiants ou refresh token invalides : traduit en 401, avec un message volontairement générique. */
public class AuthenticationFailedException extends BusinessException {

    public AuthenticationFailedException(String message) {
        super(message);
    }
}
