package ma.moroccotravel.api.ai;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Assistant de voyage IA : fournisseur Claude, configuré uniquement côté serveur. */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(AiProperties.class)
public class AiConfig {

    @Bean
    public TravelPlanGenerator travelPlanGenerator(AiProperties properties) {
        return new ClaudeTravelPlanGenerator(properties);
    }
}
