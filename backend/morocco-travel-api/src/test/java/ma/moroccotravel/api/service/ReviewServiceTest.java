package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.CreateReviewRequest;
import ma.moroccotravel.api.dto.RatingSummaryResponse;
import ma.moroccotravel.api.dto.TargetQuery;
import ma.moroccotravel.api.dto.TargetType;
import ma.moroccotravel.api.dto.UpdateReviewRequest;
import ma.moroccotravel.api.entity.NotificationType;
import ma.moroccotravel.api.entity.Review;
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
import org.springframework.data.domain.PageRequest;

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

    private ReviewService service;

    @BeforeEach
    void setUp() {
        service = new ReviewService(reviewRepository, userRepository, targetResolver, new TargetMapper(),
                notificationService);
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
