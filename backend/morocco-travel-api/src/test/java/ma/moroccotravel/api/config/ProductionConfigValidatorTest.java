package ma.moroccotravel.api.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProductionConfigValidatorTest {

    private static MockEnvironment completeEnvironment() {
        MockEnvironment environment = new MockEnvironment();
        ProductionConfigValidator.REQUIRED_VARIABLES.forEach(name -> environment.setProperty(name, "valeur"));
        return environment;
    }

    @Test
    void verify_acceptsCompleteConfiguration() {
        assertThatCode(() -> ProductionConfigValidator.verify(completeEnvironment())).doesNotThrowAnyException();
    }

    @Test
    void verify_throwsWhenVariableIsBlank() {
        MockEnvironment environment = completeEnvironment().withProperty("JWT_SECRET", "  ");

        assertThatThrownBy(() -> ProductionConfigValidator.verify(environment))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("JWT_SECRET");
    }

    @Test
    void verify_throwsAndListsEveryMissingVariable() {
        MockEnvironment environment = new MockEnvironment().withProperty("DB_HOST", "db.example");

        assertThatThrownBy(() -> ProductionConfigValidator.verify(environment))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("DB_PASSWORD")
                .hasMessageContaining("CORS_ALLOWED_ORIGINS")
                .hasMessageNotContaining("DB_HOST");
    }
}
