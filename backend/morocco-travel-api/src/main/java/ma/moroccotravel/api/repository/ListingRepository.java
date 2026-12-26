package ma.moroccotravel.api.repository;

import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingStatus;
import ma.moroccotravel.api.entity.ListingType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** Accès polymorphe aux services touristiques (tous types confondus). */
public interface ListingRepository extends JpaRepository<Listing, Long> {

    @EntityGraph(attributePaths = "destination")
    Optional<Listing> findWithDestinationById(Long id);

    /** Unicité (destination, type, nom) insensible à la casse ; {@code excludedId} null à la création. */
    @Query("""
            select count(l) > 0 from Listing l
            where l.destination.id = :destinationId and l.type = :type
              and lower(l.name) = lower(:name) and (:excludedId is null or l.id <> :excludedId)
            """)
    boolean existsDuplicate(@Param("destinationId") Long destinationId, @Param("type") ListingType type,
                            @Param("name") String name, @Param("excludedId") Long excludedId);

    /**
     * Services éligibles pour l'assistant IA : ceux d'une destination ayant un statut donné, les événements seulement
     * s'ils ont lieu pendant le séjour (début renseigné, début ≤ {@code end} et fin ≥ {@code start}, fin absente =
     * début : même règle que {@code AssistantCatalogLoader.overlaps}). Le filtre de dates est appliqué AVANT la
     * limite de {@code pageable}, par identifiant croissant. {@code eventType} vaut toujours {@code ListingType.EVENT}.
     */
    @EntityGraph(attributePaths = "destination")
    @Query("""
            select l from Listing l
            where l.destination.id = :destinationId and l.status = :status
              and (l.type <> :eventType
                   or l.id in (select e.id from Event e
                               where e.startDate is not null and e.startDate <= :end
                                 and coalesce(e.endDate, e.startDate) >= :start))
            order by l.id
            """)
    List<Listing> findAssistantEligible(@Param("destinationId") Long destinationId, @Param("status") ListingStatus status,
                                        @Param("eventType") ListingType eventType, @Param("start") LocalDate start,
                                        @Param("end") LocalDate end, Pageable pageable);

    /**
     * Services d'un statut et de types donnés, géolocalisés dans un rectangle (pré-filtre des lieux à proximité).
     * Les événements ont leur propre requête ({@link EventRepository#findUpcomingInBox}) : leur date de fin compte.
     */
    @EntityGraph(attributePaths = "destination")
    @Query("""
            select l from Listing l
            where l.status = :status and l.type in :types
              and l.latitude between :minLatitude and :maxLatitude
              and l.longitude between :minLongitude and :maxLongitude
            order by l.id
            """)
    List<Listing> findInBox(@Param("status") ListingStatus status, @Param("types") Collection<ListingType> types,
                            @Param("minLatitude") double minLatitude, @Param("maxLatitude") double maxLatitude,
                            @Param("minLongitude") double minLongitude, @Param("maxLongitude") double maxLongitude,
                            Pageable pageable);

    /** Vue d'administration : tous statuts, filtres facultatifs. */
    @EntityGraph(attributePaths = "destination")
    @Query("""
            select l from Listing l
            where (:type is null or l.type = :type)
              and (:status is null or l.status = :status)
              and (:destinationId is null or l.destination.id = :destinationId)
            """)
    Page<Listing> findForAdmin(@Param("type") ListingType type, @Param("status") ListingStatus status,
                               @Param("destinationId") Long destinationId, Pageable pageable);
}
