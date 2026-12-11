package ma.moroccotravel.api.service;

import ma.moroccotravel.api.dto.ReservationRequest;
import ma.moroccotravel.api.dto.ReservationResponse;
import ma.moroccotravel.api.entity.Accommodation;
import ma.moroccotravel.api.entity.NotificationType;
import ma.moroccotravel.api.entity.Reservation;
import ma.moroccotravel.api.entity.ReservationStatus;
import ma.moroccotravel.api.exception.DuplicateResourceException;
import ma.moroccotravel.api.exception.InvalidRequestException;
import ma.moroccotravel.api.exception.OperationNotAllowedException;
import ma.moroccotravel.api.exception.ResourceNotFoundException;
import ma.moroccotravel.api.repository.ReservationRepository;
import ma.moroccotravel.api.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Règles des demandes de réservation (sans paiement) : dates, types réservables, transitions de statut. */
@ExtendWith(MockitoExtension.class)
class ReservationServiceTest {

    /** 10 décembre 2026, 12:00 UTC (13:00 au Maroc). */
    private static final Instant NOW = Instant.parse("2026-12-10T12:00:00Z");
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 10);

    @Mock
    private ReservationRepository reservationRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private TargetResolver targetResolver;
    @Mock
    private NotificationService notificationService;

    private ReservationService service;

    @BeforeEach
    void setUp() {
        service = new ReservationService(reservationRepository, userRepository, targetResolver, new TargetMapper(),
                notificationService, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private static ReservationRequest request(Long listingId, LocalDate start, LocalDate end) {
        return new ReservationRequest(listingId, start, end, 2, "  Arrivée tardive  ");
    }

    private Reservation stored(Long id, Long userId, ReservationStatus status) {
        Reservation reservation = new Reservation();
        reservation.setId(id);
        reservation.setUser(Fixtures.user(userId));
        reservation.setListing(Fixtures.accommodation(5L));
        reservation.setStatus(status);
        reservation.setStartDate(TODAY.plusDays(3));
        reservation.setEndDate(TODAY.plusDays(5));
        reservation.setGuests(2);
        return reservation;
    }

    // ---------- Création ----------

    @Test
    void create_accommodation_savesPendingRequest() {
        Accommodation riad = Fixtures.accommodation(5L);
        when(targetResolver.activeListing(5L)).thenReturn(riad);
        when(userRepository.getReferenceById(7L)).thenReturn(Fixtures.user(7L));
        when(reservationRepository.saveAndFlush(any(Reservation.class))).thenAnswer(inv -> {
            Reservation saved = inv.getArgument(0);
            saved.setId(30L);
            return saved;
        });

        ReservationResponse response = service.create(7L, request(5L, TODAY, TODAY.plusDays(2)));

        assertThat(response.id()).isEqualTo(30L);
        assertThat(response.status()).isEqualTo(ReservationStatus.PENDING);
        assertThat(response.message()).isEqualTo("Arrivée tardive");
        assertThat(response.listing().id()).isEqualTo(5L);
        assertThat(response.requester().id()).isEqualTo(7L);
    }

    @Test
    void create_refusesNonReservableType() {
        when(targetResolver.activeListing(8L)).thenReturn(Fixtures.restaurant(8L));

        assertThatThrownBy(() -> service.create(7L, request(8L, TODAY, null)))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("hébergements et les activités");
        verify(reservationRepository, never()).saveAndFlush(any());
    }

    @Test
    void create_refusesPastStartDate_inMoroccoLocalTime() {
        when(targetResolver.activeListing(5L)).thenReturn(Fixtures.accommodation(5L));

        assertThatThrownBy(() -> service.create(7L, request(5L, TODAY.minusDays(1), TODAY.plusDays(1))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("passé");
    }

    @Test
    void create_accommodation_requiresDepartureAfterArrival_andAtMost30Nights() {
        when(targetResolver.activeListing(5L)).thenReturn(Fixtures.accommodation(5L));

        assertThatThrownBy(() -> service.create(7L, request(5L, TODAY, null)))
                .isInstanceOf(InvalidRequestException.class).hasMessageContaining("départ est obligatoire");
        assertThatThrownBy(() -> service.create(7L, request(5L, TODAY.plusDays(2), TODAY.plusDays(2))))
                .isInstanceOf(InvalidRequestException.class).hasMessageContaining("postérieure");
        assertThatThrownBy(() -> service.create(7L, request(5L, TODAY, TODAY.plusDays(31))))
                .isInstanceOf(InvalidRequestException.class).hasMessageContaining("30 nuits");
    }

    @Test
    void create_activity_refusesEndDate() {
        when(targetResolver.activeListing(6L)).thenReturn(Fixtures.activity(6L));

        assertThatThrownBy(() -> service.create(7L, request(6L, TODAY, TODAY.plusDays(1))))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("une seule date");
    }

    @Test
    void create_refusesSecondActiveRequestForSameListingAndDate() {
        when(targetResolver.activeListing(6L)).thenReturn(Fixtures.activity(6L));
        when(reservationRepository.existsByUserIdAndListingIdAndStartDateAndStatusIn(
                eq(7L), eq(6L), eq(TODAY), any())).thenReturn(true);

        assertThatThrownBy(() -> service.create(7L, request(6L, TODAY, null)))
                .isInstanceOf(DuplicateResourceException.class);
    }

    @Test
    void create_refusesWhenTooManyPendingRequests() {
        when(targetResolver.activeListing(6L)).thenReturn(Fixtures.activity(6L));
        when(reservationRepository.countByUserIdAndStatus(7L, ReservationStatus.PENDING))
                .thenReturn((long) ReservationService.MAX_PENDING_PER_USER);

        assertThatThrownBy(() -> service.create(7L, request(6L, TODAY, null)))
                .isInstanceOf(OperationNotAllowedException.class);
    }

    // ---------- Annulation ----------

    @Test
    void cancel_byOwner_setsCancelled() {
        Reservation reservation = stored(30L, 7L, ReservationStatus.CONFIRMED);
        when(reservationRepository.findForUpdate(30L)).thenReturn(Optional.of(reservation));
        when(reservationRepository.saveAndFlush(reservation)).thenReturn(reservation);

        assertThat(service.cancel(7L, 30L).status()).isEqualTo(ReservationStatus.CANCELLED);
    }

    @Test
    void cancel_byAnotherUser_isNotFound() {
        when(reservationRepository.findForUpdate(30L))
                .thenReturn(Optional.of(stored(30L, 7L, ReservationStatus.PENDING)));

        assertThatThrownBy(() -> service.cancel(99L, 30L)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void cancel_refusesFinalStatusesAndStartedStays() {
        when(reservationRepository.findForUpdate(30L))
                .thenReturn(Optional.of(stored(30L, 7L, ReservationStatus.REJECTED)));
        assertThatThrownBy(() -> service.cancel(7L, 30L)).isInstanceOf(OperationNotAllowedException.class);

        Reservation started = stored(31L, 7L, ReservationStatus.CONFIRMED);
        started.setStartDate(TODAY.minusDays(1));
        when(reservationRepository.findForUpdate(31L)).thenReturn(Optional.of(started));
        assertThatThrownBy(() -> service.cancel(7L, 31L))
                .isInstanceOf(OperationNotAllowedException.class)
                .hasMessageContaining("déjà commencée");
    }

    // ---------- Décision de l'administrateur ----------

    @Test
    void confirm_pending_setsDecisionAndNotifiesRequester() {
        Reservation reservation = stored(30L, 7L, ReservationStatus.PENDING);
        when(reservationRepository.findForUpdate(30L)).thenReturn(Optional.of(reservation));
        when(reservationRepository.saveAndFlush(reservation)).thenReturn(reservation);

        ReservationResponse response = service.confirm(30L, "  Bienvenue  ");

        assertThat(response.status()).isEqualTo(ReservationStatus.CONFIRMED);
        assertThat(response.adminNote()).isEqualTo("Bienvenue");
        assertThat(response.decidedAt()).isEqualTo(NOW);
        verify(notificationService).notify(eq(reservation.getUser()), eq(NotificationType.RESERVATION_CONFIRMED),
                any(), any(), eq(reservation));
    }

    @Test
    void reject_onlyFromPending() {
        when(reservationRepository.findForUpdate(30L))
                .thenReturn(Optional.of(stored(30L, 7L, ReservationStatus.CANCELLED)));

        assertThatThrownBy(() -> service.reject(30L, null))
                .isInstanceOf(OperationNotAllowedException.class)
                .hasMessageContaining("en attente");
        verify(notificationService, never()).notify(any(), any(), any(), any(), any());
    }

    @Test
    void decide_unknownReservation_isNotFound() {
        when(reservationRepository.findForUpdate(anyLong())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.confirm(404L, null)).isInstanceOf(ResourceNotFoundException.class);
        verify(notificationService, never()).notify(any(), any(), any(), any(), isNull());
    }
}
