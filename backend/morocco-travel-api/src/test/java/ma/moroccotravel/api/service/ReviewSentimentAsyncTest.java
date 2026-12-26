package ma.moroccotravel.api.service;

import ma.moroccotravel.api.config.AsyncConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.AbstractPlatformTransactionManager;
import org.springframework.transaction.support.DefaultTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.concurrent.atomic.AtomicReference;

import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.assertj.core.api.Assertions.assertThat;

/**
 * Analyse de sentiment déclenchée par un avis : seulement après le commit, dans le fil dédié (jamais dans la requête),
 * jamais après un rollback. Vrais proxys Spring (@Async, @TransactionalEventListener), sans base ni réseau.
 */
@SpringJUnitConfig(ReviewSentimentAsyncTest.Config.class)
@ActiveProfiles("test")
class ReviewSentimentAsyncTest {

    @Configuration(proxyBeanMethods = false)
    @EnableTransactionManagement
    @Import({AsyncConfig.class, ReviewSentimentListener.class})
    static class Config {

        /** Gestionnaire de transactions sans ressource : seuls les rappels de synchronisation comptent ici. */
        @Bean
        PlatformTransactionManager transactionManager() {
            return new AbstractPlatformTransactionManager() {
                @Override
                protected Object doGetTransaction() {
                    return new Object();
                }

                @Override
                protected void doBegin(Object transaction, TransactionDefinition definition) {
                }

                @Override
                protected void doCommit(DefaultTransactionStatus status) {
                }

                @Override
                protected void doRollback(DefaultTransactionStatus status) {
                }
            };
        }
    }

    @MockitoBean
    private ReviewSentimentService sentimentService;
    @Autowired
    private ApplicationEventPublisher publisher;
    @Autowired
    private PlatformTransactionManager transactionManager;

    @Test
    void afterCommit_analysisRunsAsynchronously_onSentimentThread() {
        AtomicReference<String> thread = new AtomicReference<>();
        doAnswer(invocation -> {
            thread.set(Thread.currentThread().getName());
            return null;
        }).when(sentimentService).analyzeQuietly(3L);

        new TransactionTemplate(transactionManager).executeWithoutResult(status ->
                publisher.publishEvent(new ReviewCommentChangedEvent(3L)));

        verify(sentimentService, timeout(5_000)).analyzeQuietly(3L);
        assertThat(thread.get()).startsWith("sentiment-").isNotEqualTo(Thread.currentThread().getName());
    }

    @Test
    void rollback_triggersNoAnalysis() {
        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            publisher.publishEvent(new ReviewCommentChangedEvent(4L));
            status.setRollbackOnly();
        });

        verify(sentimentService, after(500).never()).analyzeQuietly(anyLong());
    }

    @Test
    void eventOutsideTransaction_isIgnored() {
        publisher.publishEvent(new ReviewCommentChangedEvent(5L));

        verify(sentimentService, after(500).never()).analyzeQuietly(5L);
    }
}
