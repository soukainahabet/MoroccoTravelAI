package ma.moroccotravel.api.config;

import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.core.env.PropertyResolver;
import org.springframework.util.StringUtils;

import java.util.List;

/**
 * Profil prod : refuse le démarrage si une variable d'environnement sensible est absente <b>ou vide</b>.
 * <p>
 * Un placeholder sans valeur par défaut ({@code ${VAR}}) bloque déjà une variable absente, mais pas une
 * variable vide : une clé JWT vide ferait générer une clé aléatoire (sessions perdues à chaque redémarrage,
 * clés différentes entre instances). Le contrôle est fait dans un {@link BeanFactoryPostProcessor},
 * donc avant la création de tout bean.
 */
@Configuration(proxyBeanMethods = false)
@Profile("prod")
public class ProductionConfigValidator {

    static final List<String> REQUIRED_VARIABLES = List.of(
            "DB_HOST", "DB_NAME", "DB_USERNAME", "DB_PASSWORD",
            "JWT_SECRET", "CORS_ALLOWED_ORIGINS");

    @Bean
    static BeanFactoryPostProcessor productionConfigCheck(Environment environment) {
        return beanFactory -> verify(environment);
    }

    static void verify(PropertyResolver environment) {
        List<String> missing = REQUIRED_VARIABLES.stream()
                .filter(name -> !StringUtils.hasText(environment.getProperty(name)))
                .toList();
        if (!missing.isEmpty()) {
            throw new IllegalStateException(
                    "Configuration de production incomplète : variables d'environnement absentes ou vides : "
                            + String.join(", ", missing));
        }
    }
}
