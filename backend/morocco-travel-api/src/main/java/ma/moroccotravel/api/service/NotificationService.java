package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.NotificationResponse;
import ma.moroccotravel.api.dto.PageResponse;
import ma.moroccotravel.api.dto.UnreadCountResponse;
import ma.moroccotravel.api.entity.Notification;
import ma.moroccotravel.api.entity.NotificationType;
import ma.moroccotravel.api.entity.Reservation;
import ma.moroccotravel.api.entity.User;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.NotificationRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.Set;

/**
 * Notifications internes. Elles sont créées uniquement par les événements métier (décision sur une réservation,
 * masquage d'un avis), dans la transaction de cet événement : pas de notification sans l'événement, et inversement.
 */
@Service
@Transactional(readOnly = true)
public class NotificationService {

    static final Set<String> SORTABLE_FIELDS = Set.of("id", "createdAt");
    private static final Sort DEFAULT_SORT = Sort.by("createdAt").descending();
    private static final String RESOURCE = "Notification";

    private final NotificationRepository repository;
    private final Clock clock;

    public NotificationService(NotificationRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void notify(User recipient, NotificationType type, String title, String message, Reservation reservation) {
        Notification notification = new Notification();
        notification.setUser(recipient);
        notification.setType(type);
        notification.setTitle(title);
        notification.setMessage(message);
        notification.setReservation(reservation);
        repository.save(notification);
    }

    public PageResponse<NotificationResponse> findMine(Long userId, boolean unreadOnly, Pageable pageable) {
        Pageable validated = PageableSupport.withValidatedSort(pageable, SORTABLE_FIELDS, DEFAULT_SORT);
        return PageResponse.from(unreadOnly
                ? repository.findByUserIdAndReadAtIsNull(userId, validated)
                : repository.findByUserId(userId, validated), NotificationService::toResponse);
    }

    public UnreadCountResponse unreadCount(Long userId) {
        return new UnreadCountResponse(repository.countByUserIdAndReadAtIsNull(userId));
    }

    /** Idempotent : une notification déjà lue garde sa date de lecture. */
    @Transactional
    public NotificationResponse markAsRead(Long userId, Long id) {
        Notification notification = repository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResourceNotFoundException(RESOURCE, id));
        if (notification.getReadAt() == null) {
            notification.setReadAt(clock.instant());
        }
        return toResponse(notification);
    }

    @Transactional
    public UnreadCountResponse markAllAsRead(Long userId) {
        repository.markAllAsRead(userId, clock.instant());
        return new UnreadCountResponse(0);
    }

    static NotificationResponse toResponse(Notification notification) {
        Reservation reservation = notification.getReservation();
        return new NotificationResponse(notification.getId(), notification.getType(), notification.getTitle(),
                notification.getMessage(), reservation == null ? null : reservation.getId(),
                notification.getReadAt() != null, notification.getReadAt(), notification.getCreatedAt());
    }
}
