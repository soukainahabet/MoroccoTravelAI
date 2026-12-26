package ma.moroccotravel.api.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

/**
 * Traitements asynchrones : un seul fil pour l'analyse de sentiment des avis (quota IA limité : appels séquentiels).
 * File bornée ; au-delà, l'analyse est abandonnée (l'avis reste « non analysé », repris par le rattrapage admin).
 */
@Configuration(proxyBeanMethods = false)
@EnableAsync
public class AsyncConfig {

    public static final String SENTIMENT_EXECUTOR = "sentimentExecutor";
    private static final Logger log = LoggerFactory.getLogger(AsyncConfig.class);

    @Bean(name = SENTIMENT_EXECUTOR)
    public ThreadPoolTaskExecutor sentimentExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(1);
        executor.setQueueCapacity(200);
        executor.setThreadNamePrefix("sentiment-");
        executor.setRejectedExecutionHandler((task, pool) ->
                log.warn("Analyse de sentiment abandonnée : file d'attente pleine (avis repris par le rattrapage)"));
        executor.setWaitForTasksToCompleteOnShutdown(false);
        return executor;
    }
}
