package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.CreateReviewRequest;
import ma.moroccotravel.api.dto.RatingSummaryResponse;
import ma.moroccotravel.api.dto.TargetQuery;
import ma.moroccotravel.api.dto.TargetType;
import ma.moroccotravel.api.dto.UpdateReviewRequest;
import ma.moroccotravel.api.entity.NotificationType;
import ma.moroccotravel.api.entity.Review;
import ma.moroccotravel.api.entity.ReviewSentiment;
import ma.moroccotravel.api.entity.ReviewStatus;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.RatingStats;
import ma.moroccotravel.api.repository.ReviewRepository;
import ma.moroccotravel.api.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Avis : unicité par cible, propriété, modération, moyenne. */
@ExtendWith(MockitoExtension.class)
class ReviewServiceTest {

    @Mock
    private ReviewRepository reviewRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private TargetResolver targetResolver;
    @Mock
    private NotificationService notificationService;
    @Mock
    private ApplicationEventPublisher events;

    private ReviewService service;

    @BeforeEach
    void setUp() {
        service = new ReviewService(reviewRepository, userRepository, targetResolver, new TargetMapper(),
                notificationService, events);
    }

    private static Review review(Long id, Long authorId, ReviewStatus status) {
        Review review = new Review();
        review.setId(id);
        review.setUser(Fixtures.user(authorId));
        review.setDestination(Fixtures.destination(1L));
        review.setRating(4);
        review.setStatus(status);
        return review;
    }

    @Test
    void create_refusesSecondReviewOnSameTarget() {
        CreateReviewRequest request = new CreateReviewRequest(1L, null, 5, "Superbe");
        when(targetResolver.resolve(request)).thenReturn(new Target(Fixtures.destination(1L), null));
        when(reviewRepository.existsByUserIdAndDestinationId(7L, 1L)).thenReturn(true);

        assertThatThrownBy(() -> service.create(7L, request)).isInstanceOf(DuplicateResourceException.class);
        verify(reviewRepository, never()).saveAndFlush(any());
    }

    @Test
    void update_byAnotherUser_isNotFound() {
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(review(3L, 7L, ReviewStatus.VISIBLE)));

        assertThatThrownBy(() -> service.update(99L, 3L, new UpdateReviewRequest(1, null)))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void update_byAuthor_changesRatingAndMarksMine() {
        Review review = review(3L, 7L, ReviewStatus.VISIBLE);
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(review));
        when(reviewRepository.saveAndFlush(review)).thenReturn(review);

        var response = service.update(7L, 3L, new UpdateReviewRequest(2, "  Bof  "));

        assertThat(response.rating()).isEqualTo(2);
        assertThat(response.comment()).isEqualTo("Bof");
        assertThat(response.mine()).isTrue();
        assertThat(response.authorName()).isEqualTo("Amina B.");
    }

    // ---------- Sentiment (V13) ----------

    private static Review analyzed(Long id, Long authorId, String comment) {
        Review review = review(id, authorId, ReviewStatus.VISIBLE);
        review.setComment(comment);
        review.setSentiment(ReviewSentiment.POSITIVE);
        review.setSentimentModel("gemini-test");
        review.setSentimentAnalyzedAt(Instant.parse("2026-12-20T10:00:00Z"));
        return review;
    }

    @Test
    void create_withComment_publishesSentimentEvent_afterSave() {
        CreateReviewRequest request = new CreateReviewRequest(1L, null, 5, "  Superbe  ");
        when(targetResolver.resolve(request)).thenReturn(new Target(Fixtures.destination(1L), null));
        when(userRepository.getReferenceById(7L)).thenReturn(Fixtures.user(7L));
        when(reviewRepository.saveAndFlush(any(Review.class))).thenAnswer(invocation -> {
            Review saved = invocation.getArgument(0);
            saved.setId(3L);
            return saved;
        });
        Review stored = review(3L, 7L, ReviewStatus.VISIBLE);
        stored.setComment("Superbe");
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(stored));

        var response = service.create(7L, request);

        verify(events).publishEvent(new ReviewCommentChangedEvent(3L));
        assertThat(response.sentiment()).isNull();
    }

    @Test
    void create_withoutComment_publishesNothing() {
        CreateReviewRequest request = new CreateReviewRequest(1L, null, 5, "   ");
        when(targetResolver.resolve(request)).thenReturn(new Target(Fixtures.destination(1L), null));
        when(userRepository.getReferenceById(7L)).thenReturn(Fixtures.user(7L));
        when(reviewRepository.saveAndFlush(any(Review.class))).thenAnswer(invocation -> {
            Review saved = invocation.getArgument(0);
            saved.setId(3L);
            return saved;
        });
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(review(3L, 7L, ReviewStatus.VISIBLE)));

        service.create(7L, request);

        verify(events, never()).publishEvent(any(Object.class));
    }

    @Test
    void update_sameComment_keepsSentiment_andDoesNotReanalyze() {
        Review review = analyzed(3L, 7L, "Superbe");
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(review));
        when(reviewRepository.saveAndFlush(review)).thenReturn(review);

        var response = service.update(7L, 3L, new UpdateReviewRequest(3, " Superbe "));

        assertThat(response.sentiment()).isEqualTo(ReviewSentiment.POSITIVE);
        assertThat(review.getSentimentModel()).isEqualTo("gemini-test");
        verify(events, never()).publishEvent(any(Object.class));
    }

    @Test
    void update_changedComment_clearsStaleSentiment_andRequestsAnalysis() {
        Review review = analyzed(3L, 7L, "Superbe");
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(review));
        when(reviewRepository.saveAndFlush(review)).thenReturn(review);

        var response = service.update(7L, 3L, new UpdateReviewRequest(1, "Très décevant"));

        assertThat(response.sentiment()).isNull();
        assertThat(review.getSentimentModel()).isNull();
        assertThat(review.getSentimentAnalyzedAt()).isNull();
        verify(events).publishEvent(new ReviewCommentChangedEvent(3L));
    }

    @Test
    void update_removedComment_clearsSentiment_withoutAnalysis() {
        Review review = analyzed(3L, 7L, "Superbe");
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(review));
        when(reviewRepository.saveAndFlush(review)).thenReturn(review);

        service.update(7L, 3L, new UpdateReviewRequest(4, null));

        assertThat(review.getSentiment()).isNull();
        verify(events, never()).publishEvent(any(Object.class));
    }

    @Test
    void findForAdmin_filtersBySentiment_andExposesIt() {
        Review review = analyzed(3L, 7L, "Superbe");
        Page<Review> page = new PageImpl<>(List.of(review), PageRequest.of(0, 10), 1);
        when(reviewRepository.findForAdmin(eq(null), eq(ReviewSentiment.POSITIVE), any())).thenReturn(page);

        var result = service.findForAdmin(null, ReviewSentiment.POSITIVE, PageRequest.of(0, 10));

        assertThat(result.content()).singleElement()
                .satisfies(r -> assertThat(r.sentiment()).isEqualTo(ReviewSentiment.POSITIVE));
    }

    @Test
    void delete_byAuthor_refusesHiddenReview_toPreventBypassingModeration() {
        Review hidden = review(3L, 7L, ReviewStatus.HIDDEN);
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(hidden));

        assertThatThrownBy(() -> service.delete(7L, 3L))
                .isInstanceOf(OperationNotAllowedException.class)
                .hasMessage(ReviewService.HIDDEN_REVIEW_DELETE);
        verify(reviewRepository, never()).delete(any());
        assertThat(hidden.getStatus()).isEqualTo(ReviewStatus.HIDDEN);
    }

    @Test
    void delete_byAuthor_removesVisibleReview() {
        Review visible = review(3L, 7L, ReviewStatus.VISIBLE);
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(visible));

        service.delete(7L, 3L);

        verify(reviewRepository).delete(visible);
    }

    @Test
    void delete_byAnotherUser_isNotFound_evenWhenHidden() {
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(review(3L, 7L, ReviewStatus.HIDDEN)));

        assertThatThrownBy(() -> service.delete(99L, 3L)).isInstanceOf(ResourceNotFoundException.class);
        verify(reviewRepository, never()).delete(any());
    }

    @Test
    void deleteAsAdmin_removesHiddenReview() {
        Review hidden = review(3L, 7L, ReviewStatus.HIDDEN);
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(hidden));

        service.deleteAsAdmin(3L);

        verify(reviewRepository).delete(hidden);
    }

    @Test
    void update_byAuthor_ofHiddenReview_keepsItHidden() {
        Review hidden = review(3L, 7L, ReviewStatus.HIDDEN);
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(hidden));
        when(reviewRepository.saveAndFlush(hidden)).thenReturn(hidden);

        var response = service.update(7L, 3L, new UpdateReviewRequest(5, "Corrigé"));

        assertThat(response.status()).isEqualTo(ReviewStatus.HIDDEN);
        assertThat(hidden.getStatus()).isEqualTo(ReviewStatus.HIDDEN);
    }

    @Test
    void hide_notifiesAuthor_once() {
        Review review = review(3L, 7L, ReviewStatus.VISIBLE);
        when(reviewRepository.findWithDetailsById(3L)).thenReturn(Optional.of(review));
        when(reviewRepository.saveAndFlush(review)).thenReturn(review);

        service.updateStatus(3L, ReviewStatus.HIDDEN);
        service.updateStatus(3L, ReviewStatus.HIDDEN);

        assertThat(review.getStatus()).isEqualTo(ReviewStatus.HIDDEN);
        verify(notificationService).notify(eq(review.getUser()), eq(NotificationType.REVIEW_HIDDEN), any(), any(),
                isNull());
    }

    @Test
    void findVisible_requiresExactlyOneTarget() {
        PageRequest page = PageRequest.of(0, 10);

        assertThatThrownBy(() -> service.findVisible(new TargetQuery(null, null), null, page))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> service.findVisible(new TargetQuery(1L, 2L), null, page))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void summary_roundsAverageToOneDecimal_andHandlesNoReview() {
        when(targetResolver.destination(1L)).thenReturn(Fixtures.destination(1L));
        when(reviewRepository.statsForDestination(1L)).thenReturn(new RatingStats(4.25, 4L));

        RatingSummaryResponse summary = service.summary(new TargetQuery(1L, null));

        assertThat(summary.targetType()).isEqualTo(TargetType.DESTINATION);
        assertThat(summary.averageRating()).isEqualTo(4.3);
        assertThat(summary.reviewCount()).isEqualTo(4);

        when(targetResolver.destination(2L)).thenReturn(Fixtures.destination(2L));
        when(reviewRepository.statsForDestination(2L)).thenReturn(new RatingStats(null, 0L));
        assertThat(service.summary(new TargetQuery(2L, null)).averageRating()).isNull();
    }

    @Test
    void authorName_exposesOnlyFirstNameAndInitial() {
        User user = Fixtures.user(1L);
        assertThat(ReviewService.authorName(user)).isEqualTo("Amina B.");
    }
}
