package ma.moroccotravel.api.ai.gemini;

import ma.moroccotravel.api.ai.LandmarkRecognizer;
import ma.moroccotravel.api.ai.ReviewSentimentAnalyzer;
import ma.moroccotravel.api.ai.VisionProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Google Gemini : un seul client du SDK, créé uniquement si GEMINI_API_KEY est fournie (sinon une passerelle « non
 * configurée » qui répond 503 explicite, sans réseau). Fermé à l'arrêt de l'application (méthode close inférée).
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties({GeminiProperties.class, VisionProperties.class})
public class GeminiConfig {

    @Bean
    public GeminiGateway geminiGateway(GeminiProperties properties) {
        return properties.configured() ? new SdkGeminiGateway(properties) : GeminiGateway.unconfigured();
    }

    @Bean
    public GeminiJsonCaller geminiJsonCaller(GeminiGateway gateway, GeminiProperties properties) {
        return new GeminiJsonCaller(gateway, properties);
    }

    @Bean
    public ReviewSentimentAnalyzer reviewSentimentAnalyzer(GeminiJsonCaller caller, GeminiProperties properties) {
        return new GeminiReviewSentimentAnalyzer(caller, properties);
    }

    @Bean
    public LandmarkRecognizer landmarkRecognizer(GeminiJsonCaller caller, GeminiProperties properties) {
        return new GeminiLandmarkRecognizer(caller, properties);
    }
}
