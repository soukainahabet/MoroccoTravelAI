package ma.moroccotravel.api.service;

import ma.moroccotravel.api.config.AsyncConfig;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Analyse de sentiment après le commit de l'avis, dans un fil dédié : la création ou la modification d'un avis
 * n'attend jamais l'IA et n'échoue jamais à cause d'elle.
 */
@Component
public class ReviewSentimentListener {

    private final ReviewSentimentService service;

    public ReviewSentimentListener(ReviewSentimentService service) {
        this.service = service;
    }

    @Async(AsyncConfig.SENTIMENT_EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCommentChanged(ReviewCommentChangedEvent event) {
        service.analyzeQuietly(event.reviewId());
    }
}
