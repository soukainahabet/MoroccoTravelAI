package ma.moroccotravel.api.controller;

import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;

/** Identifiant de l'utilisateur authentifié : claim "sub" de l'access token. */
final class CurrentUser {

    private static final String ADMIN_AUTHORITY = "ROLE_ADMIN";

    private CurrentUser() {
    }

    static Long id(Jwt jwt) {
        return Long.valueOf(jwt.getSubject());
    }

    /** Endpoints publics : identifiant si un token valide est joint, sinon null (visiteur anonyme). */
    static Long idOrNull(Jwt jwt) {
        return jwt == null ? null : id(jwt);
    }

    /**
     * Rôle ADMIN de l'appelant (autorités relues en base à chaque requête par JwtUserAuthenticationConverter).
     * Utilisé sur les endpoints publics de lecture pour montrer aussi les services désactivés aux administrateurs.
     */
    static boolean isAdmin(Authentication authentication) {
        return authentication != null && authentication.isAuthenticated()
                && authentication.getAuthorities().stream()
                .anyMatch(authority -> ADMIN_AUTHORITY.equals(authority.getAuthority()));
    }
}
