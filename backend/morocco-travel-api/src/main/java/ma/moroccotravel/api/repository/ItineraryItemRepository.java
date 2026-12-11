package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.ItineraryItem;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ItineraryItemRepository extends JpaRepository<ItineraryItem, Long> {

    /** Étapes ordonnées avec leurs cibles, en une requête. */
    @EntityGraph(attributePaths = {"destination", "listing", "listing.destination"})
    List<ItineraryItem> findByItineraryIdOrderByPositionAscIdAsc(Long itineraryId);
}
