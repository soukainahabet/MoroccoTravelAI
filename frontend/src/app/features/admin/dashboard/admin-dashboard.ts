import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';

import { LISTING_TYPE_PLURALS, LISTING_TYPES, RESERVATION_STATUS_LABELS, RESERVATION_STATUSES } from '../../../core/api/admin';
import { formatPeriod } from '../../catalog/shared/catalog-format';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { AdminDashboardService, DashboardStats } from '../data-access/admin-dashboard.service';

/** `/admin`: key figures of the platform, pending reservation requests first. */
@Component({
  selector: 'mt-admin-dashboard',
  imports: [RouterLink],
  templateUrl: './admin-dashboard.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class AdminDashboard {
  private readonly dashboard = inject(AdminDashboardService);
  private readonly reload = signal(0);

  protected readonly state = toSignal(
    toObservable(this.reload).pipe(switchMap(() => toLoadState(this.dashboard.stats()))),
    { initialValue: LOADING as LoadState<DashboardStats> },
  );

  protected readonly listingTypes = LISTING_TYPES;
  protected readonly listingLabels = LISTING_TYPE_PLURALS;
  protected readonly reservationStatuses = RESERVATION_STATUSES;
  protected readonly reservationLabels = RESERVATION_STATUS_LABELS;
  protected readonly period = (start: string, end: string | null) => formatPeriod(start, end ?? start);

  /** "12", or "—" when the figure could not be read. */
  protected figure(value: number | null): string {
    return value === null ? '—' : new Intl.NumberFormat('fr-FR').format(value);
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
