package ma.moroccotravel.api.security;

import ma.moroccotravel.api.entity.Role;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.repository.UserRepository;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Transforme un JWT valide (signature, émetteur, expiration déjà vérifiés) en authentification,
 * en revérifiant le compte en base à chaque requête :
 * <ul>
 *   <li>compte existant et actif (une désactivation prend effet immédiatement) ;</li>
 *   <li>version des jetons identique (changement de mot de passe / de rôles → anciens tokens refusés) ;</li>
 *   <li>autorités = rôles actuels en base, pas ceux inscrits dans le token.</li>
 * </ul>
 * Tout refus lève {@link InvalidBearerTokenException} → 401 JSON via {@link RestSecurityErrorHandler}.
 */
@Component
public class JwtUserAuthenticationConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    private static final String REVOKED = "Session expirée ou révoquée, veuillez vous reconnecter";

    private final UserRepository userRepository;

    public JwtUserAuthenticationConverter(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        User user = userRepository.findWithRolesById(parseUserId(jwt.getSubject()))
                .filter(User::isEnabled)
                .orElseThrow(() -> new InvalidBearerTokenException(REVOKED));
        Object version = jwt.getClaims().get(JwtTokenService.VERSION_CLAIM);
        if (!(version instanceof Number number) || number.intValue() != user.getTokenVersion()) {
            throw new InvalidBearerTokenException(REVOKED);
        }
        List<GrantedAuthority> authorities = user.getRoles().stream()
                .map(Role::getName)
                .<GrantedAuthority>map(name -> new SimpleGrantedAuthority("ROLE_" + name.name()))
                .toList();
        return new JwtAuthenticationToken(jwt, authorities, jwt.getSubject());
    }

    private static Long parseUserId(String subject) {
        try {
            return Long.valueOf(subject);
        } catch (NumberFormatException e) {
            throw new InvalidBearerTokenException(REVOKED);
        }
    }
}
