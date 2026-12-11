package ma.moroccotravel.api.dto;

/**
 * Réponse de connexion / inscription / rafraîchissement.
 *
 * @param accessToken  JWT à envoyer dans l'en-tête {@code Authorization: Bearer <token>}
 * @param tokenType    toujours "Bearer"
 * @param expiresIn    durée de validité de l'access token, en secondes
 * @param refreshToken token opaque à usage unique, à échanger contre une nouvelle paire de tokens
 * @param user         profil de l'utilisateur connecté
 */
public record AuthResponse(
        String accessToken,
        String tokenType,
        long expiresIn,
        String refreshToken,
        UserResponse user
) {

    public static final String BEARER = "Bearer";

    /** Les tokens n'apparaissent jamais dans les logs. */
    @Override
    public String toString() {
        return "AuthResponse[tokenType=" + tokenType + ", expiresIn=" + expiresIn + ", user=" + user + "]";
    }
}
