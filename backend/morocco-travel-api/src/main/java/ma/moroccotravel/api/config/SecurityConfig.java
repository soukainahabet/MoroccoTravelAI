package ma.moroccotravel.api.config;

import ma.moroccotravel.api.security.RestSecurityErrorHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Sécurité de l'API REST.
 * <ul>
 *   <li>Lecture des destinations (GET) : publique.</li>
 *   <li>Création / modification / suppression : réservées au rôle ADMIN.</li>
 *   <li>CORS : configuration fournie par {@link CorsConfig}.</li>
 *   <li>Authentification HTTP Basic, sans session (stateless) : CSRF désactivé car aucune
 *       authentification par cookie n'est utilisée.</li>
 * </ul>
 * Le compte administrateur est provisoire (en mémoire, configuré via application.properties
 * et variables d'environnement) en attendant un module utilisateurs.
 */
@Configuration
public class SecurityConfig {

    private static final String DESTINATIONS = "/api/destinations/**";

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, RestSecurityErrorHandler errorHandler)
            throws Exception {
        http
                .cors(Customizer.withDefaults())
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/error").permitAll()
                        .requestMatchers(HttpMethod.GET, DESTINATIONS).permitAll()
                        .requestMatchers(HttpMethod.POST, DESTINATIONS).hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, DESTINATIONS).hasRole("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, DESTINATIONS).hasRole("ADMIN")
                        .anyRequest().authenticated())
                .httpBasic(basic -> basic.authenticationEntryPoint(errorHandler))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(errorHandler)
                        .accessDeniedHandler(errorHandler))
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable);
        return http.build();
    }
}
