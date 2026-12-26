package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Activity;
import ma.moroccotravel.api.entity.ActivityCategory;
import ma.moroccotravel.api.entity.ListingStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface ActivityRepository extends ListingTypeRepository<Activity> {

    /** Monuments et sites culturels d'un statut donné, avec leur destination (rapprochement de la reconnaissance d'image). */
    @Query("""
            select a from Activity a join fetch a.destination
            where a.status = :status and a.activityCategory in :categories
            order by a.id
            """)
    List<Activity> findLandmarks(@Param("status") ListingStatus status,
                                 @Param("categories") Collection<ActivityCategory> categories, Pageable pageable);
}
