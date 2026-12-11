package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Review;
import ma.moroccotravel.api.entity.ReviewStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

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
    @Query("select r from Review r where (:status is null or r.status = :status)")
    Page<Review> findForAdmin(@Param("status") ReviewStatus status, Pageable pageable);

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
