package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.RequesterSummary;
import ma.moroccotravel.api.dto.ReservationRequest;
import ma.moroccotravel.api.dto.ReservationResponse;
import ma.moroccotravel.api.entity.Listing;
import ma.moroccotravel.api.entity.ListingType;
import ma.moroccotravel.api.entity.NotificationType;
import ma.moroccotravel.api.entity.Reservation;
import ma.moroccotravel.api.entity.ReservationStatus;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.ReservationRepository;
import ma.moroccotravel.api.repository.UserRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.EnumSet;
import java.util.Set;

/**
 * Demandes de réservation SANS paiement ni gestion de stock : l'utilisateur envoie une demande pour un hébergement
 * ou une activité, un administrateur la confirme ou la refuse (l'utilisateur est notifié), l'utilisateur peut
 * l'annuler tant qu'elle n'a pas commencé.
 * <pre>
 *   PENDING --(admin)--> CONFIRMED | REJECTED
 *   PENDING | CONFIRMED --(demandeur)--> CANCELLED
 * </pre>
 * Les transitions verrouillent la ligne (SELECT ... FOR UPDATE) : deux décisions concurrentes sont sérialisées.
 */
@Service
@Transactional(readOnly = true)
public class ReservationService {

    /** Les dates s'entendent en heure locale du Maroc. */
    static final ZoneId MOROCCO = ZoneId.of("Africa/Casablanca");
    static final int MAX_NIGHTS = 30;
    static final int MAX_DAYS_AHEAD = 365;
    static final int MAX_PENDING_PER_USER = 10;
    static final Set<String> SORTABLE_FIELDS = Set.of("id", "status", "startDate", "createdAt", "updatedAt");
    private static final Set<ReservationStatus> ACTIVE_STATUSES = EnumSet.of(ReservationStatus.PENDING,
            ReservationStatus.CONFIRMED);
    private static final Sort DEFAULT_SORT = Sort.by("createdAt").descending();
    private static final String RESOURCE = "Réservation";

    private final ReservationRepository reservationRepository;
    private final UserRepository userRepository;
    private final TargetResolver targetResolver;
    private final TargetMapper targetMapper;
    private final NotificationService notificationService;
    private final Clock clock;

    public ReservationService(ReservationRepository reservationRepository, UserRepository userRepository,
                              TargetResolver targetResolver, TargetMapper targetMapper,
                              NotificationService notificationService, Clock clock) {
        this.reservationRepository = reservationRepository;
        this.userRepository = userRepository;
        this.targetResolver = targetResolver;
        this.targetMapper = targetMapper;
        this.notificationService = notificationService;
        this.clock = clock;
    }

    // ---------- Demandeur ----------

    @Transactional
    public ReservationResponse create(Long userId, ReservationRequest request) {
        Listing listing = targetResolver.activeListing(request.listingId());
        checkDates(listing.getType(), request);
        if (reservationRepository.existsByUserIdAndListingIdAndStartDateAndStatusIn(
                userId, listing.getId(), request.startDate(), ACTIVE_STATUSES)) {
            throw new DuplicateResourceException("Vous avez déjà une demande en cours pour ce service à cette date");
        }
        if (reservationRepository.countByUserIdAndStatus(userId, ReservationStatus.PENDING) >= MAX_PENDING_PER_USER) {
            throw new OperationNotAllowedException(
                    "Trop de demandes en attente (%d au maximum)".formatted(MAX_PENDING_PER_USER));
        }
        Reservation reservation = new Reservation();
        reservation.setUser(userRepository.getReferenceById(userId));
        reservation.setListing(listing);
        reservation.setStartDate(request.startDate());
        reservation.setEndDate(request.endDate());
        reservation.setGuests(request.guests());
        reservation.setMessage(ListingCommonMapper.trimToNull(request.message()));
        return toResponse(reservationRepository.saveAndFlush(reservation));
    }

    public PageResponse<ReservationResponse> findMine(Long userId, ReservationStatus status, Pageable pageable) {
        return PageResponse.from(reservationRepository.findByUser(userId, status, validated(pageable)),
                this::toResponse);
    }

    public ReservationResponse findMine(Long userId, Long id) {
        return toResponse(reservationRepository.findWithDetailsById(id)
                .filter(reservation -> reservation.getUser().getId().equals(userId))
                .orElseThrow(() -> notFound(id)));
    }

    /** Annulation par le demandeur : demande en attente ou confirmée, dont la date de début n'est pas passée. */
    @Transactional
    public ReservationResponse cancel(Long userId, Long id) {
        Reservation reservation = lock(id);
        if (!reservation.getUser().getId().equals(userId)) {
            throw notFound(id);
        }
        if (!ACTIVE_STATUSES.contains(reservation.getStatus())) {
            throw new OperationNotAllowedException("Seule une demande en attente ou confirmée peut être annulée");
        }
        if (reservation.getStartDate().isBefore(today())) {
            throw new OperationNotAllowedException("Impossible d'annuler une réservation déjà commencée");
        }
        reservation.setStatus(ReservationStatus.CANCELLED);
        return toResponse(reservationRepository.saveAndFlush(reservation));
    }

    // ---------- Administration ----------

    public PageResponse<ReservationResponse> findForAdmin(ReservationStatus status, Long listingId, Pageable pageable) {
        return PageResponse.from(reservationRepository.findForAdmin(status, listingId, validated(pageable)),
                this::toResponse);
    }

    public ReservationResponse findForAdmin(Long id) {
        return toResponse(reservationRepository.findWithDetailsById(id).orElseThrow(() -> notFound(id)));
    }

    @Transactional
    public ReservationResponse confirm(Long id, String adminNote) {
        return decide(id, ReservationStatus.CONFIRMED, adminNote);
    }

    @Transactional
    public ReservationResponse reject(Long id, String adminNote) {
        return decide(id, ReservationStatus.REJECTED, adminNote);
    }

    private ReservationResponse decide(Long id, ReservationStatus decision, String adminNote) {
        Reservation reservation = lock(id);
        if (reservation.getStatus() != ReservationStatus.PENDING) {
            throw new OperationNotAllowedException(
                    "Seule une demande en attente peut être confirmée ou refusée (statut actuel : %s)"
                            .formatted(reservation.getStatus()));
        }
        reservation.setStatus(decision);
        reservation.setAdminNote(ListingCommonMapper.trimToNull(adminNote));
        reservation.setDecidedAt(clock.instant());
        boolean confirmed = decision == ReservationStatus.CONFIRMED;
        String listingName = reservation.getListing().getName();
        notificationService.notify(reservation.getUser(),
                confirmed ? NotificationType.RESERVATION_CONFIRMED : NotificationType.RESERVATION_REJECTED,
                confirmed ? "Réservation confirmée" : "Réservation refusée",
                "Votre demande pour « %s » à partir du %s a été %s."
                        .formatted(listingName, reservation.getStartDate(), confirmed ? "confirmée" : "refusée"),
                reservation);
        return toResponse(reservationRepository.saveAndFlush(reservation));
    }

    // ---------- Règles ----------

    /**
     * Dates : début entre aujourd'hui (heure du Maroc) et un an. Hébergement : départ obligatoire, après l'arrivée,
     * 30 nuits au plus. Activité : une seule date. Les autres types (restaurant, événement) ne sont pas réservables.
     */
    void checkDates(ListingType type, ReservationRequest request) {
        if (type != ListingType.ACCOMMODATION && type != ListingType.ACTIVITY) {
            throw new InvalidRequestException("Seuls les hébergements et les activités peuvent être réservés");
        }
        LocalDate today = today();
        if (request.startDate().isBefore(today)) {
            throw new InvalidRequestException("La date de début ne peut pas être dans le passé");
        }
        if (request.startDate().isAfter(today.plusDays(MAX_DAYS_AHEAD))) {
            throw new InvalidRequestException(
                    "La date de début doit être dans les %d prochains jours".formatted(MAX_DAYS_AHEAD));
        }
        if (type == ListingType.ACTIVITY) {
            if (request.endDate() != null) {
                throw new InvalidRequestException("Une activité se réserve pour une seule date : endDate doit être absente");
            }
            return;
        }
        if (request.endDate() == null) {
            throw new InvalidRequestException("La date de départ est obligatoire pour un hébergement");
        }
        long nights = ChronoUnit.DAYS.between(request.startDate(), request.endDate());
        if (nights < 1) {
            throw new InvalidRequestException("La date de départ doit être postérieure à la date d'arrivée");
        }
        if (nights > MAX_NIGHTS) {
            throw new InvalidRequestException("Une demande ne peut pas dépasser %d nuits".formatted(MAX_NIGHTS));
        }
    }

    private LocalDate today() {
        return LocalDate.now(clock.withZone(MOROCCO));
    }

    private Reservation lock(Long id) {
        return reservationRepository.findForUpdate(id).orElseThrow(() -> notFound(id));
    }

    private static Pageable validated(Pageable pageable) {
        return PageableSupport.withValidatedSort(pageable, SORTABLE_FIELDS, DEFAULT_SORT);
    }

    private static ResourceNotFoundException notFound(Long id) {
        return new ResourceNotFoundException(RESOURCE, id);
    }

    private ReservationResponse toResponse(Reservation reservation) {
        User user = reservation.getUser();
        Listing listing = reservation.getListing();
        return new ReservationResponse(reservation.getId(), reservation.getStatus(),
                targetMapper.toSummary(null, listing),
                new RequesterSummary(user.getId(), user.getEmail(), user.getFirstName(), user.getLastName()),
                reservation.getStartDate(), reservation.getEndDate(), reservation.getGuests(),
                reservation.getMessage(), reservation.getAdminNote(), reservation.getDecidedAt(),
                reservation.getCreatedAt(), reservation.getUpdatedAt());
    }
}
