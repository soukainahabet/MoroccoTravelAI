package ma.moroccotravel.api.config;

import ma.moroccotravel.api.security.JwtProperties;
import ma.moroccotravel.api.security.JwtUserAuthenticationConverter;
import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.util.StringUtils;

import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.NoSuchAlgorithmException;

/**
 * Sécurité de l'API REST.
 * <ul>
 *   <li>Authentification : access token JWT (HS256) dans l'en-tête {@code Authorization: Bearer ...},
 *       émis par {@code /api/auth/login|register|refresh} ; compte, version des jetons et rôles revérifiés
 *       en base à chaque requête ({@link JwtUserAuthenticationConverter}). Aucune session (stateless), CSRF désactivé
 *       car aucune authentification par cookie n'est utilisée.</li>
 *   <li>Public : {@code /api/auth/**} ; en lecture (GET) : destinations (et leurs médias, leur météo),
 *       catalogue (hébergements, restaurants, activités, événements, médias ; HEAD également) et avis.</li>
 *   <li>Rôle ADMIN : écriture des destinations et du catalogue, {@code /api/admin/**}.</li>
 *   <li>Tout le reste : utilisateur authentifié.</li>
 *   <li>Erreurs 401/403 en JSON {@code ApiError}, sans en-tête {@code WWW-Authenticate}.</li>
 * </ul>
 */
@Configuration
@EnableConfigurationProperties(JwtProperties.class)
public class SecurityConfig {

    private static final Logger log = LoggerFactory.getLogger(SecurityConfig.class);
    private static final String DESTINATIONS = "/api/destinations/**";
    /** Catalogue touristique et médias : lecture publique, toute autre méthode réservée au rôle ADMIN. */
    private static final String[] CATALOG = {
            "/api/accommodations/**", "/api/restaurants/**", "/api/activities/**", "/api/events/**",
            "/api/listings/**", "/api/media/**"
    };
    /** Avis : lecture publique ; publication, modification, suppression par un utilisateur authentifié. */
    private static final String REVIEWS = "/api/reviews/**";
    /** Météo par position (accueil) : GET public sur ce chemin exact uniquement, sans sous-chemin. */
    private static final String POSITION_WEATHER = "/api/weather";
    /** Lieux à proximité : GET public sur ce chemin exact uniquement, sans sous-chemin. */
    private static final String NEARBY = "/api/nearby";
    private static final String AUTH_PATH = "/api/auth/";
    private static final int MIN_SECRET_BYTES = 32;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, RestSecurityErrorHandler errorHandler,
                                                   JwtUserAuthenticationConverter jwtConverter) throws Exception {
        http
                .cors(Customizer.withDefaults())
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/error").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/**").permitAll()
                        .requestMatchers(HttpMethod.GET, DESTINATIONS).permitAll()
                        .requestMatchers(HttpMethod.POST, DESTINATIONS).hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, DESTINATIONS).hasRole("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, DESTINATIONS).hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, CATALOG).permitAll()
                        // HEAD = GET sans corps (Spring MVC le sert avec les @GetMapping) : même règle que GET
                        .requestMatchers(HttpMethod.HEAD, CATALOG).permitAll()
                        .requestMatchers(CATALOG).hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, REVIEWS).permitAll()
                        .requestMatchers(HttpMethod.GET, POSITION_WEATHER).permitAll()
                        .requestMatchers(HttpMethod.GET, NEARBY).permitAll()
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated())
                .oauth2ResourceServer(resourceServer -> resourceServer
                        .bearerTokenResolver(bearerTokenResolver())
                        .authenticationEntryPoint(errorHandler)
                        .accessDeniedHandler(errorHandler)
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtConverter)))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(errorHandler)
                        .accessDeniedHandler(errorHandler))
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable);
        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    /** Clé de signature HS256. Absente hors prod : clé aléatoire (la prod exige JWT_SECRET, cf. ProductionConfigValidator). */
    @Bean
    public SecretKey jwtSigningKey(JwtProperties properties) throws NoSuchAlgorithmException {
        if (!StringUtils.hasText(properties.secret())) {
            log.warn("JWT_SECRET absent : clé de signature aléatoire générée, les tokens seront invalidés au redémarrage");
            KeyGenerator generator = KeyGenerator.getInstance("HmacSHA256");
            generator.init(256);
            return generator.generateKey();
        }
        byte[] secret = properties.secret().getBytes(StandardCharsets.UTF_8);
        if (secret.length < MIN_SECRET_BYTES) {
            throw new IllegalStateException("JWT_SECRET doit contenir au moins " + MIN_SECRET_BYTES + " octets");
        }
        return new SecretKeySpec(secret, "HmacSHA256");
    }

    @Bean
    public JwtEncoder jwtEncoder(SecretKey jwtSigningKey) {
        return NimbusJwtEncoder.withSecretKey(jwtSigningKey).algorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    public JwtDecoder jwtDecoder(SecretKey jwtSigningKey, JwtProperties properties) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(jwtSigningKey).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(properties.issuer()));
        return decoder;
    }

    /**
     * Les endpoints /api/auth/** ignorent l'en-tête Authorization : un access token expiré joint par le client
     * (intercepteur Angular) ne doit pas bloquer la connexion ni le rafraîchissement de la session.
     */
    static BearerTokenResolver bearerTokenResolver() {
        DefaultBearerTokenResolver delegate = new DefaultBearerTokenResolver();
        return request -> request.getRequestURI().startsWith(request.getContextPath() + AUTH_PATH)
                ? null
                : delegate.resolve(request);
    }
}
