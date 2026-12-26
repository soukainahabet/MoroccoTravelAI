package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.ReviewSentimentAnalyzer;
import ma.moroccotravel.api.ai.ReviewSentimentAnalyzer.ReviewText;
import ma.moroccotravel.api.dto.SentimentBackfillResponse;
import ma.moroccotravel.api.entity.Review;
import ma.moroccotravel.api.entity.ReviewSentiment;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.repository.ReviewRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Sentiment des avis (POSITIVE, NEUTRAL, NEGATIVE) déterminé par l'IA. Aucune transaction n'est ouverte pendant
 * l'appel au fournisseur : lecture puis écriture conditionnelle par le repository (le résultat d'un commentaire
 * modifié entre-temps est ignoré). Un avis sans commentaire n'est jamais analysé ; un avis déjà analysé ne l'est
 * plus tant que son commentaire ne change pas ({@link ReviewService} efface alors le sentiment).
 */
@Service
public class ReviewSentimentService {

    static final int DEFAULT_BACKFILL_LIMIT = 20;
    static final int MAX_BACKFILL_LIMIT = 50;
    static final String NOT_CONFIGURED = "L'analyse de sentiment n'est pas configurée sur le serveur. "
            + "L'administrateur doit définir la variable d'environnement GEMINI_API_KEY puis redémarrer l'API.";

    private static final Logger log = LoggerFactory.getLogger(ReviewSentimentService.class);

    private final ReviewRepository reviewRepository;
    private final ReviewSentimentAnalyzer analyzer;
    private final Clock clock;
    private final AtomicBoolean backfillRunning = new AtomicBoolean();

    public ReviewSentimentService(ReviewRepository reviewRepository, ReviewSentimentAnalyzer analyzer, Clock clock) {
        this.reviewRepository = reviewRepository;
        this.analyzer = analyzer;
        this.clock = clock;
    }

    /**
     * Analyse d'un avis après sa création ou la modification de son commentaire. Ne lève jamais d'exception :
     * fournisseur absent, indisponible ou réponse invalide laissent l'avis « non analysé » (repris par le rattrapage).
     */
    public void analyzeQuietly(Long reviewId) {
        if (!analyzer.isConfigured()) {
            return;
        }
        try {
            Review review = reviewRepository.findById(reviewId).orElse(null);
            if (review == null || review.getComment() == null || review.getSentiment() != null) {
                return;
            }
            ReviewText text = new ReviewText(review.getId(), review.getRating(), review.getComment());
            save(List.of(text), analyzer.analyze(List.of(text)));
        } catch (ExternalServiceException e) {
            log.warn("Analyse de sentiment de l'avis {} reportée : fournisseur indisponible", reviewId);
        } catch (RuntimeException e) {
            log.warn("Analyse de sentiment de l'avis {} reportée ({})", reviewId, e.getClass().getSimpleName());
        }
    }

    /**
     * Rattrapage administrateur : analyse au plus {@code limit} avis commentés non analysés (les plus anciens),
     * par lots de {@link ReviewSentimentAnalyzer#MAX_BATCH}. Un seul rattrapage à la fois. Si le fournisseur échoue
     * après un premier lot réussi, le résultat partiel est renvoyé ; s'il échoue dès le premier lot, 503.
     *
     * @param limit null : {@value #DEFAULT_BACKFILL_LIMIT} ; sinon de 1 à {@value #MAX_BACKFILL_LIMIT}
     */
    public SentimentBackfillResponse backfill(Integer limit) {
        int size = limit == null ? DEFAULT_BACKFILL_LIMIT : limit;
        if (size < 1 || size > MAX_BACKFILL_LIMIT) {
            throw new InvalidRequestException("limit doit être compris entre 1 et " + MAX_BACKFILL_LIMIT);
        }
        if (!analyzer.isConfigured()) {
            throw new ExternalServiceException(NOT_CONFIGURED);
        }
        if (!backfillRunning.compareAndSet(false, true)) {
            throw new OperationNotAllowedException("Un rattrapage de l'analyse de sentiment est déjà en cours");
        }
        try {
            List<Review> pending = reviewRepository.findPendingSentiment(PageRequest.of(0, size));
            int analyzed = 0;
            String message = null;
            for (int start = 0; start < pending.size(); start += ReviewSentimentAnalyzer.MAX_BATCH) {
                List<ReviewText> batch = pending.subList(start, Math.min(pending.size(), start + ReviewSentimentAnalyzer.MAX_BATCH))
                        .stream().map(r -> new ReviewText(r.getId(), r.getRating(), r.getComment())).toList();
                Map<Long, ReviewSentiment> result;
                try {
                    result = analyzer.analyze(batch);
                } catch (ExternalServiceException e) {
                    if (analyzed == 0) {
                        throw e;
                    }
                    message = "Rattrapage interrompu : " + e.getMessage();
                    break;
                }
                analyzed += save(batch, result);
            }
            long remaining = reviewRepository.countPendingSentiment();
            if (message == null) {
                message = analyzed + " avis analysé" + (analyzed > 1 ? "s" : "") + ", " + remaining
                        + " restant" + (remaining > 1 ? "s" : "") + " à analyser.";
            }
            return new SentimentBackfillResponse(pending.size(), analyzed, remaining, analyzer.model(), message);
        } finally {
            backfillRunning.set(false);
        }
    }

    /** Écrit les résultats (écriture conditionnelle) ; renvoie le nombre d'avis effectivement mis à jour. */
    private int save(List<ReviewText> texts, Map<Long, ReviewSentiment> result) {
        int saved = 0;
        for (ReviewText text : texts) {
            ReviewSentiment sentiment = result.get(text.id());
            if (sentiment != null) {
                saved += reviewRepository.saveSentiment(text.id(), text.comment(), sentiment, analyzer.model(),
                        clock.instant());
            }
        }
        return saved;
    }
}
