import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { combineLatest, switchMap } from 'rxjs';

import { PageResponse } from '../../../core/api/page';
import { Reservation, RESERVATION_STATUS_LABELS, RESERVATION_STATUSES, ReservationStatus } from '../../../core/api/reservation';
import { TARGET_TYPE_LABELS, targetLink } from '../../../core/api/target';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { formatLongDate } from '../../destinations/destination-detail/detail-format';
import { PhotoCreditLine } from '../../destinations/photo-credit/photo-credit';
import { CARD_IMAGE_WIDTH } from '../../../shared/images/image-url';
import { RetryImage } from '../../../shared/images/retry-image';
import { ZelligePlaceholder } from '../../../shared/images/zellige-placeholder';
import { PhotoDisplay } from '../../destinations/photo-credit/photo-display';
import { ReservationService } from '../data-access/reservation.service';
import { guestsLabel, parseStatus, RESERVATION_STATUS_TONES, reservationPeriod } from '../reservation-rules';

export const PAGE_SIZE = 10;

/** Plural labels of the status filter. */
const FILTER_LABELS: Readonly<Record<ReservationStatus, string>> = {
  PENDING: 'En attente',
  CONFIRMED: 'Confirmées',
  REJECTED: 'Refusées',
  CANCELLED: 'Annulées',
};

/** `/reservations`: the user's reservation requests, newest first, filtered by `?status=` and paged by `?page=`. */
@Component({
  selector: 'mt-reservation-list',
  imports: [RouterLink, Pagination, PhotoCreditLine, RetryImage, ZelligePlaceholder],
  templateUrl: './reservation-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ReservationList {
  /** `?status=` and `?page=` (1-based), bound by the router. */
  readonly status = input<string>();
  readonly page = input<string>();

  private readonly reservations = inject(ReservationService);
  private readonly router = inject(Router);
  private readonly reload = signal(0);

  protected readonly statusFilter = computed(() => parseStatus(this.status()));
  protected readonly pageIndex = computed(() => {
    const raw = this.page();
    return raw && /^[1-9]\d{0,5}$/.test(raw) ? Number(raw) - 1 : 0;
  });

  /** Filter and page together: changing both (new filter, back to page 1) makes a single request. */
  private readonly query = computed(() => ({ status: this.statusFilter(), page: this.pageIndex() }));

  protected readonly state = toSignal(
    combineLatest([toObservable(this.query), toObservable(this.reload)]).pipe(
      switchMap(([{ status, page }]) =>
        toLoadState(this.reservations.list(status, { page, size: PAGE_SIZE, sort: 'createdAt,desc' })),
      ),
    ),
    { initialValue: LOADING as LoadState<PageResponse<Reservation>> },
  );

  protected readonly filters: readonly { value: ReservationStatus | null; label: string }[] = [
    { value: null, label: 'Toutes' },
    ...RESERVATION_STATUSES.map((value) => ({ value, label: FILTER_LABELS[value] })),
  ];
  protected readonly statusLabels = RESERVATION_STATUS_LABELS;
  protected readonly statusTones = RESERVATION_STATUS_TONES;
  protected readonly typeLabels = TARGET_TYPE_LABELS;
  protected readonly period = reservationPeriod;
  protected readonly guestsLabel = guestsLabel;
  protected readonly formatDate = formatLongDate;
  protected readonly targetLink = targetLink;
  /** Photo of the listing (500 px, new attempts before the zellige); credit only once displayed. */
  protected readonly photo = new PhotoDisplay(CARD_IMAGE_WIDTH);

  constructor() {
    // Beyond the last page (edited URL, cancelled requests): go to the last page.
    effect(() => {
      const s = this.state();
      if (s.status === 'success' && s.value.content.length === 0 && s.value.number > 0 && s.value.totalPages > 0) {
        const last = s.value.totalPages;
        void this.router.navigate([], { queryParams: { page: last > 1 ? last : null }, queryParamsHandling: 'merge', replaceUrl: true });
      }
    });
  }

  protected filterBy(status: ReservationStatus | null): void {
    void this.router.navigate([], { queryParams: { status, page: null }, queryParamsHandling: 'merge' });
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
