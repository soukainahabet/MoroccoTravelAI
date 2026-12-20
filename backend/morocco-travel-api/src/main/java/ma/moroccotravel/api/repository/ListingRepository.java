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

    /** Services d'une destination ayant un statut donné (assistant IA : catalogue ACTIF transmis au modèle). */
    @EntityGraph(attributePaths = "destination")
    List<Listing> findByDestinationIdAndStatusOrderByIdAsc(Long destinationId, ListingStatus status, Pageable pageable);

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
