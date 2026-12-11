package ma.moroccotravel.api.service;

import ma.moroccotravel.api.entity.Notification;
import ma.moroccotravel.api.entity.NotificationType;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.NotificationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-10T12:00:00Z");

    @Mock
    private NotificationRepository repository;

    private NotificationService service;

    @BeforeEach
    void setUp() {
        service = new NotificationService(repository, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private static Notification notification(Instant readAt) {
        Notification notification = new Notification();
        notification.setId(4L);
        notification.setUser(Fixtures.user(7L));
        notification.setType(NotificationType.RESERVATION_CONFIRMED);
        notification.setTitle("Réservation confirmée");
        notification.setMessage("Message");
        notification.setReadAt(readAt);
        return notification;
    }

    @Test
    void markAsRead_setsReadAtOnce() {
        Instant earlier = NOW.minusSeconds(3600);
        when(repository.findByIdAndUserId(4L, 7L)).thenReturn(Optional.of(notification(null)),
                Optional.of(notification(earlier)));

        assertThat(service.markAsRead(7L, 4L).readAt()).isEqualTo(NOW);
        assertThat(service.markAsRead(7L, 4L).readAt()).isEqualTo(earlier);
    }

    @Test
    void markAsRead_notificationOfAnotherUser_isNotFound() {
        when(repository.findByIdAndUserId(4L, 99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.markAsRead(99L, 4L)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void markAllAsRead_updatesOnlyCurrentUser() {
        assertThat(service.markAllAsRead(7L).unread()).isZero();
        verify(repository).markAllAsRead(7L, NOW);
    }
}
