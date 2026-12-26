package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Event;
import ma.moroccotravel.api.entity.ListingStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface EventRepository extends ListingTypeRepository<Event> {

    /** Événements d'un statut, non terminés à {@code today}, géolocalisés dans un rectangle (lieux à proximité). */
    @EntityGraph(attributePaths = "destination")
    @Query("""
            select e from Event e
            where e.status = :status and e.endDate >= :today
              and e.latitude between :minLatitude and :maxLatitude
              and e.longitude between :minLongitude and :maxLongitude
            order by e.id
            """)
    List<Event> findUpcomingInBox(@Param("status") ListingStatus status, @Param("today") LocalDate today,
                                  @Param("minLatitude") double minLatitude, @Param("maxLatitude") double maxLatitude,
                                  @Param("minLongitude") double minLongitude,
                                  @Param("maxLongitude") double maxLongitude, Pageable pageable);
}
