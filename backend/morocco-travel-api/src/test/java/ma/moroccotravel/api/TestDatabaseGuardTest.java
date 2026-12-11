package ma.moroccotravel.api;

import com.zaxxer.hikari.HikariDataSource;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import javax.sql.DataSource;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Vérifie le garde-fou sans connexion MySQL (HikariDataSource et la configuration Flyway ne se connectent pas). */
class TestDatabaseGuardTest {

    private static HikariDataSource dataSource(String url) {
        HikariDataSource dataSource = new HikariDataSource();
        dataSource.setJdbcUrl(url);
        return dataSource;
    }

    @Test
    void check_acceptsTestDatabase() {
        assertThatCode(() -> TestDatabaseGuard.check(dataSource(
                "jdbc:mysql://localhost:3306/morocco_travel_db_test?createDatabaseIfNotExist=true&useSSL=false")))
                .doesNotThrowAnyException();
    }

    @Test
    void check_rejectsDevelopmentDatabase() {
        assertThatThrownBy(() -> TestDatabaseGuard.check(dataSource(
                "jdbc:mysql://localhost:3306/morocco_travel_db?useSSL=false")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("morocco_travel_db_test");
    }

    @Test
    void check_rejectsDatabaseWhoseNameOnlyStartsWithTestName() {
        assertThatThrownBy(() -> TestDatabaseGuard.check(dataSource(
                "jdbc:mysql://localhost:3306/morocco_travel_db_test_old")))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void check_acceptsOnlyLocalServerOnPort3306() {
        for (String accepted : new String[]{
                "jdbc:mysql://localhost:3306/morocco_travel_db_test",
                "jdbc:mysql://127.0.0.1:3306/morocco_travel_db_test?useSSL=false",
                "jdbc:mysql://localhost/morocco_travel_db_test"}) {
            assertThatCode(() -> TestDatabaseGuard.check(dataSource(accepted))).as(accepted).doesNotThrowAnyException();
        }
        for (String rejected : new String[]{
                "jdbc:mysql://db.example.com:3306/morocco_travel_db_test",
                "jdbc:mysql://192.168.1.20:3306/morocco_travel_db_test",
                "jdbc:mysql://localhost:3307/morocco_travel_db_test",
                "jdbc:mysql://127.0.0.1:33060/morocco_travel_db_test",
                "jdbc:mysql://localhost.example.com:3306/morocco_travel_db_test",
                "jdbc:mysql://localhost:3306,db.example.com:3306/morocco_travel_db_test",
                "jdbc:mysql://user@db.example.com/morocco_travel_db_test"}) {
            assertThatThrownBy(() -> TestDatabaseGuard.check(dataSource(rejected))).as(rejected)
                    .isInstanceOf(IllegalStateException.class);
        }
    }

    @Test
    void checkEnvironment_rejectsAnyIndependentFlywayConnectionProperty() {
        for (String property : TestDatabaseGuard.FORBIDDEN_FLYWAY_PROPERTIES) {
            MockEnvironment environment = new MockEnvironment().withProperty(property, "x");
            assertThatThrownBy(() -> TestDatabaseGuard.checkEnvironment(environment))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining(property);
        }
        assertThatCode(() -> TestDatabaseGuard.checkEnvironment(new MockEnvironment()))
                .doesNotThrowAnyException();
    }

    @Test
    void checkFlyway_acceptsOnlyTheControlledDataSourceInstance() {
        HikariDataSource controlledDataSource = dataSource("jdbc:mysql://localhost:3306/morocco_travel_db_test");
        Set<DataSource> controlled = Collections.newSetFromMap(new IdentityHashMap<>());
        controlled.add(controlledDataSource);

        assertThatCode(() -> TestDatabaseGuard.checkFlyway(
                new FluentConfiguration().dataSource(controlledDataSource), controlled))
                .doesNotThrowAnyException();
        // Même URL mais autre instance (connexion construite à part pour Flyway) : refusée
        assertThatThrownBy(() -> TestDatabaseGuard.checkFlyway(new FluentConfiguration().dataSource(
                dataSource("jdbc:mysql://localhost:3306/morocco_travel_db_test")), controlled))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> TestDatabaseGuard.checkFlyway(new FluentConfiguration().dataSource(
                dataSource("jdbc:mysql://localhost:3306/morocco_travel_db")), controlled))
                .isInstanceOf(IllegalStateException.class);
    }
}
