package ma.moroccotravel.api.security;

import ma.moroccotravel.api.entity.Role;
import ma.moroccotravel.api.entity.User;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

/** Émission des access tokens JWT (HS256), validés ensuite par le resource server Spring Security. */
@Service
public class JwtTokenService {

    /** Rôles au moment de l'émission (information pour le client) ; l'autorisation utilise les rôles en base. */
    public static final String ROLES_CLAIM = "roles";
    public static final String EMAIL_CLAIM = "email";
    /** Version des jetons de l'utilisateur au moment de l'émission (cf. User#tokenVersion). */
    public static final String VERSION_CLAIM = "ver";

    private final JwtEncoder encoder;
    private final JwtProperties properties;
    private final Clock clock;

    public JwtTokenService(JwtEncoder encoder, JwtProperties properties, Clock clock) {
        this.encoder = encoder;
        this.properties = properties;
        this.clock = clock;
    }

    public AccessToken createAccessToken(User user) {
        Instant now = clock.instant();
        List<String> roles = user.getRoles().stream().map(Role::getName).map(Enum::name).sorted().toList();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(properties.issuer())
                .subject(String.valueOf(user.getId()))
                .issuedAt(now)
                .expiresAt(now.plus(properties.accessTokenTtl()))
                .claim(EMAIL_CLAIM, user.getEmail())
                .claim(ROLES_CLAIM, roles)
                .claim(VERSION_CLAIM, user.getTokenVersion())
                .build();
        JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
        String value = encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
        return new AccessToken(value, properties.accessTokenTtl().toSeconds());
    }

    /** Access token émis et sa durée de validité en secondes. */
    public record AccessToken(String value, long expiresInSeconds) {

        @Override
        public String toString() {
            return "AccessToken[expiresInSeconds=" + expiresInSeconds + "]";
        }
    }
}
