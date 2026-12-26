package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Review;
import ma.moroccotravel.api.entity.ReviewSentiment;
import ma.moroccotravel.api.entity.ReviewStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface ReviewRepository extends JpaRepository<Review, Long> {

    @EntityGraph(attributePaths = {"user", "destination", "listing", "listing.destination"})
    Optional<Review> findWithDetailsById(Long id);

    @EntityGraph(attributePaths = {"user", "destination", "listing", "listing.destination"})
    Page<Review> findByDestinationIdAndStatus(Long destinationId, ReviewStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "destination", "listing", "listing.destination"})
    Page<Review> findByListingIdAndStatus(Long listingId, ReviewStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "destination", "listing", "listing.destination"})
    Page<Review> findByUserId(Long userId, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "destination", "listing", "listing.destination"})
    @Query("""
            select r from Review r
            where (:status is null or r.status = :status)
              and (:sentiment is null or r.sentiment = :sentiment)
            """)
    Page<Review> findForAdmin(@Param("status") ReviewStatus status, @Param("sentiment") ReviewSentiment sentiment,
                              Pageable pageable);

    /** Avis commentés pas encore analysés, les plus anciens d'abord (rattrapage par lots). */
    @Query("select r from Review r where r.sentiment is null and r.comment is not null order by r.id")
    List<Review> findPendingSentiment(Pageable pageable);

    @Query("select count(r) from Review r where r.sentiment is null and r.comment is not null")
    long countPendingSentiment();

    /**
     * Enregistre un sentiment seulement si le commentaire analysé est toujours celui de l'avis et qu'aucun résultat
     * n'a été écrit entre-temps (modification concurrente : le résultat périmé est ignoré). UPDATE direct : la date
     * de modification de l'avis ({@code updated_at}) n'est pas touchée.
     *
     * @return 1 si le sentiment est enregistré, 0 sinon
     */
    @Transactional
    @Modifying
    @Query("""
            update Review r set r.sentiment = :sentiment, r.sentimentModel = :model, r.sentimentAnalyzedAt = :analyzedAt
            where r.id = :id and r.comment = :comment and r.sentiment is null
            """)
    int saveSentiment(@Param("id") Long id, @Param("comment") String comment,
                      @Param("sentiment") ReviewSentiment sentiment, @Param("model") String model,
                      @Param("analyzedAt") Instant analyzedAt);

    boolean existsByUserIdAndDestinationId(Long userId, Long destinationId);

    boolean existsByUserIdAndListingId(Long userId, Long listingId);

    @Query("""
            select new ma.moroccotravel.api.repository.RatingStats(avg(r.rating), count(r))
            from Review r where r.destination.id = :destinationId
              and r.status = ma.moroccotravel.api.entity.ReviewStatus.VISIBLE
            """)
    RatingStats statsForDestination(@Param("destinationId") Long destinationId);

    @Query("""
            select new ma.moroccotravel.api.repository.RatingStats(avg(r.rating), count(r))
            from Review r where r.listing.id = :listingId
              and r.status = ma.moroccotravel.api.entity.ReviewStatus.VISIBLE
            """)
    RatingStats statsForListing(@Param("listingId") Long listingId);
}
