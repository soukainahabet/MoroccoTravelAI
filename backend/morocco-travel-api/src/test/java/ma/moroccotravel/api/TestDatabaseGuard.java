package ma.moroccotravel.api;

import com.zaxxer.hikari.HikariDataSource;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.Configuration;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.core.env.Environment;

import javax.sql.DataSource;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Garde-fou des tests qui utilisent MySQL : refuse toute source de données autre que la base
 * dédiée {@value #TEST_DATABASE}, y compris une connexion Flyway indépendante.
 * <p>
 * Trois contrôles, tous antérieurs à la moindre connexion ou migration :
 * <ol>
 *   <li><b>Configuration</b> (à l'enregistrement du post-processeur, avant la création des beans applicatifs) :
 *       {@code spring.flyway.url}, {@code spring.flyway.user} et {@code spring.flyway.password} doivent être absentes,
 *       quelle que soit leur source (fichier, variable d'environnement SPRING_FLYWAY_*, propriété système,
 *       SPRING_APPLICATION_JSON…). Sinon Spring Boot créerait pour Flyway une connexion distincte, non contrôlée.</li>
 *   <li><b>DataSource</b> (à la création de chaque bean DataSource, avant toute connexion) : HikariCP sur
 *       {@value #TEST_DATABASE} exclusivement, sur le serveur local (localhost ou 127.0.0.1, port 3306). Une variable SPRING_DATASOURCE_URL pointant vers la base de
 *       développement (elle l'emporterait sur application-test.properties) est donc refusée.</li>
 *   <li><b>Flyway</b> (à la création du bean Flyway, avant {@code FlywayMigrationInitializer} qui migre) :
 *       Flyway doit utiliser exactement l'une des DataSource contrôlées au point 2 (même instance).</li>
 * </ol>
 * Ces contrôles sont portés par les classes de test elles-mêmes : ils s'appliquent aussi aux tests lancés
 * depuis IntelliJ. À importer dans chaque test qui démarre une DataSource : {@code @Import(TestDatabaseGuard.class)}.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestDatabaseGuard {

    public static final String TEST_DATABASE = "morocco_travel_db_test";

    /** Propriétés qui feraient ouvrir à Flyway sa propre connexion, hors de la DataSource contrôlée. */
    static final List<String> FORBIDDEN_FLYWAY_PROPERTIES =
            List.of("spring.flyway.url", "spring.flyway.user", "spring.flyway.password");

    /**
     * Serveur MySQL local uniquement : localhost ou 127.0.0.1, port 3306 explicite ou omis
     * (MySQL Connector/J utilise alors 3306 par défaut). Tout autre hôte, port ou liste d'hôtes est refusé.
     */
    private static final Pattern TEST_URL =
            Pattern.compile("^jdbc:mysql://(localhost|127\\.0\\.0\\.1)(:3306)?/" + TEST_DATABASE + "(\\?.*)?$");

    @Bean
    static BeanPostProcessor testDatabaseGuardPostProcessor(Environment environment) {
        checkEnvironment(environment);
        Set<DataSource> controlled = Collections.newSetFromMap(new IdentityHashMap<>());
        return new BeanPostProcessor() {
            @Override
            public Object postProcessBeforeInitialization(Object bean, String beanName) {
                if (bean instanceof DataSource dataSource) {
                    check(dataSource);
                    controlled.add(dataSource);
                }
                if (bean instanceof Flyway flyway) {
                    checkFlyway(flyway.getConfiguration(), controlled);
                }
                return bean;
            }

            @Override
            public Object postProcessAfterInitialization(Object bean, String beanName) {
                if (bean instanceof DataSource dataSource && !controlled.contains(dataSource)) {
                    check(dataSource); // instance éventuellement remplacée par un autre post-processeur
                    controlled.add(dataSource);
                }
                return bean;
            }
        };
    }

    static void checkEnvironment(Environment environment) {
        for (String property : FORBIDDEN_FLYWAY_PROPERTIES) {
            if (environment.containsProperty(property)) {
                throw new IllegalStateException("Tests refusés : la propriété " + property
                        + " est définie (connexion Flyway indépendante interdite ; Flyway doit utiliser la base "
                        + TEST_DATABASE + " via la DataSource contrôlée)");
            }
        }
    }

    static void check(DataSource dataSource) {
        if (!(dataSource instanceof HikariDataSource hikari)) {
            throw new IllegalStateException("Tests refusés : source de données inattendue "
                    + dataSource.getClass().getName() + " (base " + TEST_DATABASE + " attendue)");
        }
        String url = hikari.getJdbcUrl();
        if (url == null || !TEST_URL.matcher(url).matches()) {
            throw new IllegalStateException("Tests refusés : ils doivent utiliser exclusivement la base "
                    + TEST_DATABASE + ", URL reçue : " + url);
        }
    }

    static void checkFlyway(Configuration configuration, Set<DataSource> controlled) {
        DataSource flywayDataSource = configuration.getDataSource();
        if (flywayDataSource == null || !controlled.contains(flywayDataSource)) {
            throw new IllegalStateException("Tests refusés : Flyway n'utilise pas la DataSource contrôlée de la base "
                    + TEST_DATABASE + " (source reçue : "
                    + (flywayDataSource == null ? "aucune" : flywayDataSource.getClass().getName()) + ")");
        }
    }
}
