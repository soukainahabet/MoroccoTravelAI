package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Favorite;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface FavoriteRepository extends JpaRepository<Favorite, Long> {

    @EntityGraph(attributePaths = {"destination", "listing", "listing.destination"})
    Page<Favorite> findByUserId(Long userId, Pageable pageable);

    Optional<Favorite> findByIdAndUserId(Long id, Long userId);

    boolean existsByUserIdAndDestinationId(Long userId, Long destinationId);

    boolean existsByUserIdAndListingId(Long userId, Long listingId);

    long countByUserId(Long userId);
}
