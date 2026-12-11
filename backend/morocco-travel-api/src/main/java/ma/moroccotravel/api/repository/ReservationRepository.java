package ma.moroccotravel.api.repository;

import jakarta.persistence.LockModeType;
import ma.moroccotravel.api.entity.Reservation;
import ma.moroccotravel.api.entity.ReservationStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.Optional;

public interface ReservationRepository extends JpaRepository<Reservation, Long> {

    @EntityGraph(attributePaths = {"user", "listing", "listing.destination"})
    Optional<Reservation> findWithDetailsById(Long id);

    /** Verrou en écriture : deux décisions concurrentes sur la même demande sont sérialisées. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from Reservation r where r.id = :id")
    Optional<Reservation> findForUpdate(@Param("id") Long id);

    @EntityGraph(attributePaths = {"user", "listing", "listing.destination"})
    @Query("select r from Reservation r where r.user.id = :userId and (:status is null or r.status = :status)")
    Page<Reservation> findByUser(@Param("userId") Long userId, @Param("status") ReservationStatus status,
                                 Pageable pageable);

    @EntityGraph(attributePaths = {"user", "listing", "listing.destination"})
    @Query("""
            select r from Reservation r
            where (:status is null or r.status = :status)
              and (:listingId is null or r.listing.id = :listingId)
            """)
    Page<Reservation> findForAdmin(@Param("status") ReservationStatus status, @Param("listingId") Long listingId,
                                   Pageable pageable);

    boolean existsByListingId(Long listingId);

    boolean existsByUserIdAndListingIdAndStartDateAndStatusIn(Long userId, Long listingId, LocalDate startDate,
                                                              Collection<ReservationStatus> statuses);

    long countByUserIdAndStatus(Long userId, ReservationStatus status);
}
