package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Destination;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface DestinationRepository extends JpaRepository<Destination, Long>, JpaSpecificationExecutor<Destination> {

    boolean existsByNameIgnoreCaseAndCityIgnoreCase(String name, String city);

    boolean existsByNameIgnoreCaseAndCityIgnoreCaseAndIdNot(String name, String city, Long id);

    /**
     * Destinations géolocalisées dans un rectangle (pré-filtre des lieux à proximité ; la distance exacte est
     * calculée ensuite). Les destinations sans coordonnées sont exclues par le BETWEEN (NULL).
     */
    @Query("""
            select d from Destination d
            where d.latitude between :minLatitude and :maxLatitude
              and d.longitude between :minLongitude and :maxLongitude
            order by d.id
            """)
    List<Destination> findInBox(@Param("minLatitude") double minLatitude, @Param("maxLatitude") double maxLatitude,
                                @Param("minLongitude") double minLongitude, @Param("maxLongitude") double maxLongitude,
                                Pageable pageable);
}
