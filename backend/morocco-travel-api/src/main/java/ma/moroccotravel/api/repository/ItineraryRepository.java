package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Itinerary;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ItineraryRepository extends JpaRepository<Itinerary, Long> {

    Page<Itinerary> findByUserId(Long userId, Pageable pageable);

    /** Itinéraire de l'utilisateur : un itinéraire d'un autre utilisateur est traité comme introuvable. */
    Optional<Itinerary> findByIdAndUserId(Long id, Long userId);

    long countByUserId(Long userId);
}
