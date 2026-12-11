package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Media;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MediaRepository extends JpaRepository<Media, Long> {

    List<Media> findByDestinationIdOrderByPositionAscIdAsc(Long destinationId);

    List<Media> findByListingIdOrderByPositionAscIdAsc(Long listingId);

    long countByDestinationId(Long destinationId);

    long countByListingId(Long listingId);
}
