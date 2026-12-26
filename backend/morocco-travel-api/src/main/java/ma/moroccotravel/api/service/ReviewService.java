package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.CreateReviewRequest;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.RatingSummaryResponse;
import ma.moroccotravel.api.dto.ReviewResponse;
import ma.moroccotravel.api.dto.TargetReference;
import ma.moroccotravel.api.dto.TargetType;
import ma.moroccotravel.api.dto.UpdateReviewRequest;
import ma.moroccotravel.api.entity.Listing;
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
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;
import java.util.Set;

/**
 * Avis et notes : un avis par utilisateur et par cible (destination ou service actif), modifiable et supprimable
 * par son auteur, masquable par un administrateur. Le public ne voit que les avis visibles.
 */
@Service
@Transactional(readOnly = true)
public class ReviewService {

    static final Set<String> SORTABLE_FIELDS = Set.of("id", "rating", "createdAt", "updatedAt");
    private static final Sort DEFAULT_SORT = Sort.by("createdAt").descending();
    private static final String RESOURCE = "Avis";
    static final String HIDDEN_REVIEW_DELETE =
            "Cet avis a été masqué par la modération : il ne peut pas être supprimé par son auteur";

    private final ReviewRepository reviewRepository;
    private final UserRepository userRepository;
    private final TargetResolver targetResolver;
    private final TargetMapper targetMapper;
    private final NotificationService notificationService;
    private final ApplicationEventPublisher events;

    public ReviewService(ReviewRepository reviewRepository, UserRepository userRepository,
                         TargetResolver targetResolver, TargetMapper targetMapper,
                         NotificationService notificationService, ApplicationEventPublisher events) {
        this.reviewRepository = reviewRepository;
        this.userRepository = userRepository;
        this.targetResolver = targetResolver;
        this.targetMapper = targetMapper;
        this.notificationService = notificationService;
        this.events = events;
    }

    @Transactional
    public ReviewResponse create(Long userId, CreateReviewRequest request) {
        Target target = targetResolver.resolve(request);
        boolean exists = target.isDestination()
                ? reviewRepository.existsByUserIdAndDestinationId(userId, target.destination().getId())
                : reviewRepository.existsByUserIdAndListingId(userId, target.listing().getId());
        if (exists) {
            throw new DuplicateResourceException("Vous avez déjà publié un avis sur cet élément : modifiez-le");
        }
        Review review = new Review();
        review.setUser(userRepository.getReferenceById(userId));
        review.setDestination(target.destination());
        review.setListing(target.listing());
        review.setRating(request.rating());
        review.setComment(ListingCommonMapper.trimToNull(request.comment()));
        Review saved = reviewRepository.saveAndFlush(review);
        if (saved.getComment() != null) {
            // Analyse de sentiment après le commit, hors de cette transaction (jamais bloquante).
            events.publishEvent(new ReviewCommentChangedEvent(saved.getId()));
        }
        return toResponse(getWithDetails(saved.getId()), userId);
    }

    /**
     * Modification par l'auteur uniquement (un avis d'un autre utilisateur est traité comme introuvable). Un
     * commentaire modifié efface le sentiment devenu périmé et relance l'analyse après le commit ; un commentaire
     * inchangé garde son sentiment (aucune nouvelle analyse).
     */
    @Transactional
    public ReviewResponse update(Long userId, Long id, UpdateReviewRequest request) {
        Review review = getOwned(userId, id);
        String comment = ListingCommonMapper.trimToNull(request.comment());
        boolean commentChanged = !Objects.equals(review.getComment(), comment);
        review.setRating(request.rating());
        review.setComment(comment);
        if (commentChanged) {
            review.setSentiment(null);
            review.setSentimentModel(null);
            review.setSentimentAnalyzedAt(null);
        }
        Review saved = reviewRepository.saveAndFlush(review);
        if (commentChanged && comment != null) {
            events.publishEvent(new ReviewCommentChangedEvent(saved.getId()));
        }
        return toResponse(saved, userId);
    }

    /**
     * Suppression par l'auteur. Un avis masqué par la modération (HIDDEN) ne peut pas être supprimé par son auteur :
     * sinon, supprimer puis republier contournerait la modération (le nouvel avis serait VISIBLE). Il reste
     * modifiable (toujours masqué) et supprimable par un administrateur.
     */
    @Transactional
    public void delete(Long userId, Long id) {
        Review review = getOwned(userId, id);
        if (review.getStatus() == ReviewStatus.HIDDEN) {
            throw new OperationNotAllowedException(HIDDEN_REVIEW_DELETE);
        }
        reviewRepository.delete(review);
    }

    /** Avis visibles d'une destination ou d'un service (exactement une cible). */
    public PageResponse<ReviewResponse> findVisible(TargetReference reference, Long viewerId, Pageable pageable) {
        Pageable validated = validated(pageable);
        checkSingleTarget(reference);
        if (reference.destinationId() != null) {
            targetResolver.destination(reference.destinationId());
            return PageResponse.from(reviewRepository.findByDestinationIdAndStatus(
                    reference.destinationId(), ReviewStatus.VISIBLE, validated), review -> toResponse(review, viewerId));
        }
        targetResolver.activeListing(reference.listingId());
        return PageResponse.from(reviewRepository.findByListingIdAndStatus(
                reference.listingId(), ReviewStatus.VISIBLE, validated), review -> toResponse(review, viewerId));
    }

    /** Note moyenne (au dixième) et nombre d'avis visibles. */
    public RatingSummaryResponse summary(TargetReference reference) {
        checkSingleTarget(reference);
        if (reference.destinationId() != null) {
            targetResolver.destination(reference.destinationId());
            return summary(TargetType.DESTINATION, reference.destinationId(),
                    reviewRepository.statsForDestination(reference.destinationId()));
        }
        Listing listing = targetResolver.activeListing(reference.listingId());
        return summary(TargetType.valueOf(listing.getType().name()), listing.getId(),
                reviewRepository.statsForListing(listing.getId()));
    }

    /** Avis de l'utilisateur connecté, quel que soit leur statut (il voit ceux masqués par la modération). */
    public PageResponse<ReviewResponse> findMine(Long userId, Pageable pageable) {
        return PageResponse.from(reviewRepository.findByUserId(userId, validated(pageable)),
                review -> toResponse(review, userId));
    }

    // ---------- Administration ----------

    /** Filtres facultatifs et combinables : statut de modération et sentiment. */
    public PageResponse<ReviewResponse> findForAdmin(ReviewStatus status, ReviewSentiment sentiment, Pageable pageable) {
        return PageResponse.from(reviewRepository.findForAdmin(status, sentiment, validated(pageable)),
                review -> toResponse(review, null));
    }

    /** Masque ou rétablit un avis ; l'auteur est notifié quand son avis est masqué. */
    @Transactional
    public ReviewResponse updateStatus(Long id, ReviewStatus status) {
        Review review = getWithDetails(id);
        if (review.getStatus() != status) {
            review.setStatus(status);
            if (status == ReviewStatus.HIDDEN) {
                notificationService.notify(review.getUser(), NotificationType.REVIEW_HIDDEN, "Avis masqué",
                        "Votre avis sur « %s » a été masqué par la modération."
                                .formatted(targetMapper.toSummary(review.getDestination(), review.getListing()).name()),
                        null);
            }
        }
        return toResponse(reviewRepository.saveAndFlush(review), null);
    }

    @Transactional
    public void deleteAsAdmin(Long id) {
        reviewRepository.delete(getWithDetails(id));
    }

    // ---------- Interne ----------

    private Review getOwned(Long userId, Long id) {
        return reviewRepository.findWithDetailsById(id)
                .filter(review -> review.getUser().getId().equals(userId))
                .orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
    }

    private Review getWithDetails(Long id) {
        return reviewRepository.findWithDetailsById(id).orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
    }

    private static void checkSingleTarget(TargetReference reference) {
        if ((reference.destinationId() == null) == (reference.listingId() == null)) {
            throw new InvalidRequestException("Indiquez exactement une cible : destinationId ou listingId");
        }
    }

    private static Pageable validated(Pageable pageable) {
        return PageableSupport.withValidatedSort(pageable, SORTABLE_FIELDS, DEFAULT_SORT);
    }

    private static RatingSummaryResponse summary(TargetType type, Long id, RatingStats stats) {
        Double average = stats.average() == null ? null
                : BigDecimal.valueOf(stats.average()).setScale(1, RoundingMode.HALF_UP).doubleValue();
        return new RatingSummaryResponse(type, id, average, stats.count() == null ? 0 : stats.count());
    }

    private ReviewResponse toResponse(Review review, Long viewerId) {
        User author = review.getUser();
        return new ReviewResponse(review.getId(), targetMapper.toSummary(review.getDestination(), review.getListing()),
                authorName(author), review.getRating(), review.getComment(), review.getStatus(), review.getSentiment(),
                viewerId != null && viewerId.equals(author.getId()), review.getCreatedAt(), review.getUpdatedAt());
    }

    /** "Prénom N." : ni nom complet ni email exposés publiquement. */
    static String authorName(User user) {
        String lastName = user.getLastName() == null ? "" : user.getLastName().trim();
        return lastName.isEmpty() ? user.getFirstName() : user.getFirstName() + " " + lastName.charAt(0) + ".";
    }
}
