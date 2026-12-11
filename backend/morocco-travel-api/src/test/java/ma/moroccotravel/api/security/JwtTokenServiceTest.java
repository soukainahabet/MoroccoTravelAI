package ma.moroccotravel.api.security;

import ma.moroccotravel.api.entity.Role;
import ma.moroccotravel.api.entity.RoleName;
import ma.moroccotravel.api.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Émission réelle (Nimbus) puis validation par un décodeur configuré comme dans SecurityConfig. */
class JwtTokenServiceTest {

    private static final SecretKey KEY = new SecretKeySpec(
            "cle-de-test-de-32-octets-minimum!!".getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    private static final JwtProperties PROPERTIES =
            new JwtProperties(null, "morocco-travel-api", Duration.ofMinutes(15), Duration.ofDays(7));

    private static JwtTokenService serviceAt(Instant now) {
        return new JwtTokenService(NimbusJwtEncoder.withSecretKey(KEY).algorithm(MacAlgorithm.HS256).build(),
                PROPERTIES, Clock.fixed(now, ZoneOffset.UTC));
    }

    private static JwtDecoder decoder(String issuer) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(KEY).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(issuer));
        return decoder;
    }

    private static User user() {
        User user = new User();
        user.setId(42L);
        user.setEmail("amina@example.ma");
        for (RoleName name : RoleName.values()) {
            Role role = new Role();
            role.setName(name);
            user.getRoles().add(role);
        }
        return user;
    }

    @Test
    void createAccessToken_containsSubjectEmailRolesAndExpiry() {
        JwtTokenService.AccessToken token = serviceAt(Instant.now()).createAccessToken(user());

        Jwt jwt = decoder("morocco-travel-api").decode(token.value());

        assertThat(token.expiresInSeconds()).isEqualTo(900);
        assertThat(jwt.getSubject()).isEqualTo("42");
        assertThat(jwt.getClaimAsString(JwtTokenService.EMAIL_CLAIM)).isEqualTo("amina@example.ma");
        assertThat(jwt.getClaimAsStringList(JwtTokenService.ROLES_CLAIM)).containsExactly("ADMIN", "USER");
        assertThat(((Number) jwt.getClaim(JwtTokenService.VERSION_CLAIM)).intValue()).isZero();
        assertThat(jwt.getExpiresAt()).isEqualTo(jwt.getIssuedAt().plus(Duration.ofMinutes(15)));
    }

    @Test
    void expiredToken_isRejected() {
        JwtTokenService.AccessToken token = serviceAt(Instant.now().minus(Duration.ofHours(1))).createAccessToken(user());

        assertThatThrownBy(() -> decoder("morocco-travel-api").decode(token.value())).isInstanceOf(JwtException.class);
    }

    @Test
    void tokenFromAnotherIssuer_isRejected() {
        JwtTokenService.AccessToken token = serviceAt(Instant.now()).createAccessToken(user());

        assertThatThrownBy(() -> decoder("autre-emetteur").decode(token.value())).isInstanceOf(JwtException.class);
    }

    @Test
    void toString_neverContainsTheToken() {
        JwtTokenService.AccessToken token = serviceAt(Instant.now()).createAccessToken(user());

        assertThat(token.toString()).doesNotContain(token.value());
    }
}
