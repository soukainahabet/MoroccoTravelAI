package ma.moroccotravel.api.ai;

import ma.moroccotravel.api.ai.gemini.GeminiJsonCaller;
import ma.moroccotravel.api.ai.gemini.GeminiProperties;
import ma.moroccotravel.api.ai.gemini.GeminiTravelPlanGenerator;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Locale;

/**
 * Assistant de voyage IA, configuré uniquement côté serveur. Fournisseur choisi par {@code app.ai.provider}
 * (variable AI_PROVIDER) : {@code claude} (défaut) ou {@code gemini}. Les deux restent disponibles ; aucun repli
 * automatique de l'un vers l'autre.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties({AiProperties.class, AssistantRateLimitProperties.class})
public class AiConfig {

    static final String CLAUDE = "claude";
    static final String GEMINI = "gemini";

    @Bean
    public TravelPlanGenerator travelPlanGenerator(@Value("${app.ai.provider:claude}") String provider,
                                                   AiProperties properties, GeminiJsonCaller geminiCaller,
                                                   GeminiProperties geminiProperties) {
        return switch (normalize(provider)) {
            case CLAUDE -> new ClaudeTravelPlanGenerator(properties);
            case GEMINI -> new GeminiTravelPlanGenerator(geminiCaller, geminiProperties);
            default -> throw new IllegalArgumentException("app.ai.provider doit valoir claude ou gemini");
        };
    }

    static String normalize(String provider) {
        return provider == null || provider.isBlank() ? CLAUDE : provider.trim().toLowerCase(Locale.ROOT);
    }
}
