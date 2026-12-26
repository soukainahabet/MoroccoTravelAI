package ma.moroccotravel.api.service;

import ma.moroccotravel.api.ai.ReviewSentimentAnalyzer;
import ma.moroccotravel.api.ai.ReviewSentimentAnalyzer.ReviewText;
import ma.moroccotravel.api.entity.Review;
import ma.moroccotravel.api.entity.ReviewSentiment;
import ma.moroccotravel.api.entity.ReviewStatus;
import ma.moroccotravel.api.exception.ExternalServiceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.repository.ReviewRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.data.domain.Pageable;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Sentiment des avis : jamais bloquant, jamais répété, écriture conditionnelle, rattrapage borné par lots. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ReviewSentimentServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-22T10:00:00Z");

    @Mock
    private ReviewRepository reviewRepository;
    @Mock
    private ReviewSentimentAnalyzer analyzer;

    private ReviewSentimentService service;

    @BeforeEach
    void setUp() {
        service = new ReviewSentimentService(reviewRepository, analyzer, Clock.fixed(NOW, ZoneOffset.UTC));
        when(analyzer.isConfigured()).thenReturn(true);
        when(analyzer.model()).thenReturn("sentiment-model");
    }

    private static Review review(long id, String comment, ReviewSentiment sentiment) {
        Review review = new Review();
        review.setId(id);
        review.setUser(Fixtures.user(7L));
        review.setRating(4);
        review.setStatus(ReviewStatus.VISIBLE);
        review.setComment(comment);
        review.setSentiment(sentiment);
        return review;
    }

    @Test
    void analyze_savesResult_conditionallyOnTheAnalyzedComment() {
        when(reviewRepository.findById(3L)).thenReturn(Optional.of(review(3L, "Superbe", null)));
        when(analyzer.analyze(List.of(new ReviewText(3L, 4, "Superbe")))).thenReturn(Map.of(3L, ReviewSentiment.POSITIVE));

        service.analyzeQuietly(3L);

        verify(reviewRepository).saveSentiment(3L, "Superbe", ReviewSentiment.POSITIVE, "sentiment-model", NOW);
    }

    @Test
    void analyze_skipsReviewWithoutComment_alreadyAnalyzed_orDeleted() {
        when(reviewRepository.findById(1L)).thenReturn(Optional.of(review(1L, null, null)));
        when(reviewRepository.findById(2L)).thenReturn(Optional.of(review(2L, "Bien", ReviewSentiment.POSITIVE)));
        when(reviewRepository.findById(3L)).thenReturn(Optional.empty());

        service.analyzeQuietly(1L);
        service.analyzeQuietly(2L);
        service.analyzeQuietly(3L);

        verify(analyzer, never()).analyze(anyList());
        verify(reviewRepository, never()).saveSentiment(anyLong(), anyString(), any(), anyString(), any());
    }

    @Test
    void analyze_notConfigured_touchesNothing() {
        when(analyzer.isConfigured()).thenReturn(false);

        service.analyzeQuietly(3L);

        verifyNoInteractions(reviewRepository);
    }

    @Test
    void analyze_providerFailure_isSwallowed_reviewStaysUnanalyzed() {
        when(reviewRepository.findById(3L)).thenReturn(Optional.of(review(3L, "Superbe", null)));
        when(analyzer.analyze(anyList())).thenThrow(new ExternalServiceException("quota"));

        assertThatCode(() -> service.analyzeQuietly(3L)).doesNotThrowAnyException();
        verify(reviewRepository, never()).saveSentiment(anyLong(), anyString(), any(), anyString(), any());
    }

    @Test
    void analyze_unexpectedFailure_isSwallowed() {
        when(reviewRepository.findById(3L)).thenThrow(new IllegalStateException("db down"));

        assertThatCode(() -> service.analyzeQuietly(3L)).doesNotThrowAnyException();
    }

    @Test
    void analyze_unclassifiedReview_isNotSaved() {
        when(reviewRepository.findById(3L)).thenReturn(Optional.of(review(3L, "???", null)));
        when(analyzer.analyze(anyList())).thenReturn(Map.of());

        service.analyzeQuietly(3L);

        verify(reviewRepository, never()).saveSentiment(anyLong(), anyString(), any(), anyString(), any());
    }

    // ---------- Rattrapage ----------

    private List<Review> pending(int count) {
        return LongStream.rangeClosed(1, count).mapToObj(i -> review(i, "Avis " + i, null)).toList();
    }

    @Test
    void backfill_limitIsValidated() {
        assertThatThrownBy(() -> service.backfill(0)).isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> service.backfill(51)).isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(reviewRepository);
    }

    @Test
    void backfill_notConfigured_isA503() {
        when(analyzer.isConfigured()).thenReturn(false);

        assertThatThrownBy(() -> service.backfill(null))
                .isInstanceOf(ExternalServiceException.class)
                .hasMessageContaining("GEMINI_API_KEY");
    }

    @Test
    void backfill_analyzesInBatchesOfTen_andReportsRemaining() {
        List<Review> reviews = pending(25);
        when(reviewRepository.findPendingSentiment(any(Pageable.class))).thenReturn(reviews);
        when(analyzer.analyze(anyList())).thenAnswer(invocation -> {
            List<ReviewText> batch = invocation.getArgument(0);
            Map<Long, ReviewSentiment> result = new HashMap<>();
            batch.forEach(text -> result.put(text.id(), ReviewSentiment.NEUTRAL));
            return result;
        });
        when(reviewRepository.saveSentiment(anyLong(), anyString(), eq(ReviewSentiment.NEUTRAL), anyString(), any()))
                .thenReturn(1);
        when(reviewRepository.countPendingSentiment()).thenReturn(5L);

        var response = service.backfill(25);

        verify(analyzer, times(3)).analyze(anyList());
        assertThat(response.processed()).isEqualTo(25);
        assertThat(response.analyzed()).isEqualTo(25);
        assertThat(response.remaining()).isEqualTo(5);
        assertThat(response.model()).isEqualTo("sentiment-model");
    }

    @Test
    void backfill_defaultLimitIsTwenty() {
        when(reviewRepository.findPendingSentiment(any(Pageable.class))).thenReturn(List.of());

        var response = service.backfill(null);

        verify(reviewRepository).findPendingSentiment(org.springframework.data.domain.PageRequest.of(0, 20));
        assertThat(response.processed()).isZero();
    }

    @Test
    void backfill_failureOnFirstBatch_isA503() {
        when(reviewRepository.findPendingSentiment(any(Pageable.class))).thenReturn(pending(3));
        when(analyzer.analyze(anyList())).thenThrow(new ExternalServiceException("saturé"));

        assertThatThrownBy(() -> service.backfill(3)).isInstanceOf(ExternalServiceException.class).hasMessage("saturé");
    }

    @Test
    void backfill_failureAfterFirstBatch_returnsPartialResult_andCanRunAgain() {
        when(reviewRepository.findPendingSentiment(any(Pageable.class))).thenReturn(pending(15));
        when(analyzer.analyze(anyList()))
                .thenAnswer(invocation -> {
                    Map<Long, ReviewSentiment> result = new HashMap<>();
                    ((List<ReviewText>) invocation.getArgument(0)).forEach(t -> result.put(t.id(), ReviewSentiment.POSITIVE));
                    return result;
                })
                .thenThrow(new ExternalServiceException("quota atteint"));
        when(reviewRepository.saveSentiment(anyLong(), anyString(), any(), anyString(), any())).thenReturn(1);
        when(reviewRepository.countPendingSentiment()).thenReturn(5L);

        var response = service.backfill(15);

        assertThat(response.analyzed()).isEqualTo(10);
        assertThat(response.message()).contains("interrompu").contains("quota atteint");
        // Le verrou est libéré : un nouveau rattrapage est accepté.
        when(reviewRepository.findPendingSentiment(any(Pageable.class))).thenReturn(List.of());
        assertThatCode(() -> service.backfill(5)).doesNotThrowAnyException();
    }

    @Test
    void backfill_staleComment_isNotCounted() {
        when(reviewRepository.findPendingSentiment(any(Pageable.class))).thenReturn(pending(1));
        when(analyzer.analyze(anyList())).thenReturn(Map.of(1L, ReviewSentiment.NEGATIVE));
        when(reviewRepository.saveSentiment(anyLong(), anyString(), any(), anyString(), any())).thenReturn(0);

        assertThat(service.backfill(1).analyzed()).isZero();
    }
}
