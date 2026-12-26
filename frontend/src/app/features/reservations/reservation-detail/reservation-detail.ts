import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';

import { Reservation, RESERVATION_STATUS_LABELS } from '../../../core/api/reservation';
import { TARGET_TYPE_LABELS, targetLink } from '../../../core/api/target';
import { errorMessage } from '../../../core/http/api-error';
import { formatLongDate } from '../../destinations/destination-detail/detail-format';
import { PhotoCreditLine } from '../../destinations/photo-credit/photo-credit';
import { CARD_IMAGE_WIDTH } from '../../../shared/images/image-url';
import { RetryImage } from '../../../shared/images/retry-image';
import { ZelligePlaceholder } from '../../../shared/images/zellige-placeholder';
import { PhotoDisplay } from '../../destinations/photo-credit/photo-display';
import { parseId } from '../../itineraries/itinerary-format';
import { ReservationService } from '../data-access/reservation.service';
import { canCancel, guestsLabel, RESERVATION_STATUS_TONES, reservationPeriod } from '../reservation-rules';

type DetailState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'success'; reservation: Reservation };

/** Explanation of each status for the requester. */
const STATUS_HELP: Readonly<Record<Reservation['status'], string>> = {
  PENDING: 'Votre demande a bien été reçue : elle sera confirmée ou refusée, et vous en serez notifié.',
  CONFIRMED: 'Votre demande a été confirmée. Aucun paiement n’est demandé sur MoroccoTravelAI.',
  REJECTED: 'Votre demande a été refusée.',
  CANCELLED: 'Vous avez annulé cette demande.',
};

/** `/reservations/:id`: one reservation request of the user, which they can cancel while the rules allow it. */
@Component({
  selector: 'mt-reservation-detail',
  imports: [RouterLink, PhotoCreditLine, RetryImage, ZelligePlaceholder],
  templateUrl: './reservation-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ReservationDetail {
  /** Route parameter `:id`. */
  readonly id = input.required<string>();

  private readonly reservations = inject(ReservationService);
  private readonly title = inject(Title);
  private readonly cancelButton = viewChild<ElementRef<HTMLButtonElement>>('cancelButton');
  private readonly keepButton = viewChild<ElementRef<HTMLButtonElement>>('keepButton');

  protected readonly reservationId = computed(() => parseId(this.id()));
  protected readonly state = signal<DetailState>({ status: 'loading' });
  protected readonly confirming = signal(false);
  protected readonly cancelling = signal(false);
  protected readonly cancelError = signal<string | null>(null);
  protected readonly cancelled = signal(false);

  protected readonly cancellable = computed(() => {
    const s = this.state();
    return s.status === 'success' && canCancel(s.reservation);
  });

  protected readonly statusLabels = RESERVATION_STATUS_LABELS;
  protected readonly statusTones = RESERVATION_STATUS_TONES;
  protected readonly statusHelp = STATUS_HELP;
  protected readonly typeLabels = TARGET_TYPE_LABELS;
  protected readonly period = reservationPeriod;
  protected readonly guestsLabel = guestsLabel;
  protected readonly formatDate = formatLongDate;
  protected readonly targetLink = targetLink;
  /** Photo of the listing (500 px, new attempts before the zellige); credit only once displayed. */
  protected readonly photo = new PhotoDisplay(CARD_IMAGE_WIDTH);

  constructor() {
    effect(() => {
      this.reservationId();
      untracked(() => this.load());
    });
    effect(() => {
      const s = this.state();
      if (s.status === 'success') {
        this.title.setTitle(`Réservation · ${s.reservation.listing.name} · MoroccoTravelAI`);
      }
    });
  }

  protected load(): void {
    const id = this.reservationId();
    this.confirming.set(false);
    this.cancelError.set(null);
    this.cancelled.set(false);
    if (id === null) {
      this.state.set({ status: 'not-found' });
      return;
    }
    this.state.set({ status: 'loading' });
    this.reservations.get(id).subscribe({
      next: (reservation) => this.state.set({ status: 'success', reservation }),
      error: (error: unknown) =>
        this.state.set(
          error instanceof HttpErrorResponse && error.status === 404
            ? { status: 'not-found' }
            : { status: 'error', message: errorMessage(error) },
        ),
    });
  }

  protected askCancel(): void {
    this.cancelError.set(null);
    this.confirming.set(true);
    setTimeout(() => this.keepButton()?.nativeElement.focus());
  }

  protected keep(): void {
    this.confirming.set(false);
    setTimeout(() => this.cancelButton()?.nativeElement.focus());
  }

  protected confirmCancel(): void {
    const s = this.state();
    if (s.status !== 'success') return;
    this.cancelling.set(true);
    this.cancelError.set(null);
    this.reservations.cancel(s.reservation.id).subscribe({
      next: (reservation) => {
        this.cancelling.set(false);
        this.confirming.set(false);
        this.cancelled.set(true);
        this.state.set({ status: 'success', reservation });
      },
      error: (error: unknown) => {
        this.cancelling.set(false);
        this.confirming.set(false);
        // Already started, decided meanwhile (422)…
        this.cancelError.set(errorMessage(error));
      },
    });
  }
}
