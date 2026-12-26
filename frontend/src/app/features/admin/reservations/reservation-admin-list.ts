import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { combineLatest, switchMap } from 'rxjs';

import {
  AdminReservation,
  isReservationStatus,
  RESERVATION_STATUS_LABELS,
  RESERVATION_STATUSES,
  ReservationStatus,
} from '../../../core/api/admin';
import { PageResponse } from '../../../core/api/page';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { formatPeriod } from '../../catalog/shared/catalog-format';
import { AdminReservationService } from '../data-access/admin-reservation.service';
import { pageIndex, parseId } from '../shared/admin-form';
import { formatInstant, RESERVATION_STATUS_CLASSES } from '../shared/admin-format';

const PAGE_SIZE = 20;

/** `/admin/reservations`: reservation requests, newest first, by status (and listing). */
@Component({
  selector: 'mt-reservation-admin-list',
  imports: [RouterLink, Pagination],
  templateUrl: './reservation-admin-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ReservationAdminList {
  readonly page = input<string>();
  readonly status = input<string>();
  readonly listingId = input<string>();

  private readonly reservations = inject(AdminReservationService);
  private readonly router = inject(Router);
  private readonly reload = signal(0);

  protected readonly query = computed(() => ({
    status: isReservationStatus(this.status()) ? (this.status() as ReservationStatus) : undefined,
    listingId: parseId(this.listingId()) ?? undefined,
  }));
  private readonly pageIdx = computed(() => pageIndex(this.page()));
  protected readonly statuses = RESERVATION_STATUSES;
  protected readonly statusLabels = RESERVATION_STATUS_LABELS;
  protected readonly statusClasses = RESERVATION_STATUS_CLASSES;
  protected readonly date = formatInstant;
  protected readonly period = (start: string, end: string | null) => formatPeriod(start, end ?? start);

  protected readonly state = toSignal(
    combineLatest([toObservable(this.query), toObservable(this.pageIdx), toObservable(this.reload)]).pipe(
      switchMap(([query, page]) => toLoadState(this.reservations.list(query, { page, size: PAGE_SIZE, sort: 'createdAt,desc' }))),
    ),
    { initialValue: LOADING as LoadState<PageResponse<AdminReservation>> },
  );

  protected filter(status: ReservationStatus | undefined): void {
    void this.router.navigate([], { queryParams: { status: status ?? null, page: null }, queryParamsHandling: 'merge' });
  }

  protected clearListing(): void {
    void this.router.navigate([], { queryParams: { listingId: null, page: null }, queryParamsHandling: 'merge' });
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
