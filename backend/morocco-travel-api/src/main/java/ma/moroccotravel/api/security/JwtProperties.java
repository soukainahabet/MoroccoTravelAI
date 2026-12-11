package ma.moroccotravel.api.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * Paramètres JWT ({@code app.security.jwt.*}).
 *
 * @param secret          clé HMAC-SHA256 (variable JWT_SECRET, au moins 32 octets). Vide hors prod :
 *                        une clé aléatoire est générée au démarrage (tokens invalidés à chaque redémarrage).
 * @param issuer          émetteur inscrit et vérifié dans chaque token
 * @param accessTokenTtl  durée de vie d'un access token
 * @param refreshTokenTtl durée de vie d'un refresh token
 */
@ConfigurationProperties("app.security.jwt")
public record JwtProperties(String secret, String issuer, Duration accessTokenTtl, Duration refreshTokenTtl) {

    @Override
    public String toString() {
        return "JwtProperties[issuer=" + issuer + ", accessTokenTtl=" + accessTokenTtl
                + ", refreshTokenTtl=" + refreshTokenTtl + "]";
    }
}
