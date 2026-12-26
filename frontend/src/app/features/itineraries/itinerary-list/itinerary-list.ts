import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { combineLatest, switchMap } from 'rxjs';

import { ItinerarySummary } from '../../../core/api/itinerary';
import { PageResponse } from '../../../core/api/page';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { ItineraryService } from '../data-access/itinerary.service';
import { tripOf } from '../../planner/planner-meta';
import { itineraryDays, itineraryPeriod } from '../itinerary-format';

const PAGE_SIZE = 12;

/** `/itineraries`: the user's itineraries, most recently updated first (`GET /api/itineraries`). */
@Component({
  selector: 'mt-itinerary-list',
  imports: [RouterLink, Pagination],
  templateUrl: './itinerary-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ItineraryList {
  /** `?page=` (1-based), bound by the router. */
  readonly page = input<string>();

  private readonly itineraries = inject(ItineraryService);
  private readonly router = inject(Router);
  private readonly reload = signal(0);

  protected readonly pageIndex = computed(() => {
    const raw = this.page();
    return raw && /^[1-9]\d{0,5}$/.test(raw) ? Number(raw) - 1 : 0;
  });

  protected readonly state = toSignal(
    combineLatest([toObservable(this.pageIndex), toObservable(this.reload)]).pipe(
      switchMap(([page]) => toLoadState(this.itineraries.list({ page, size: PAGE_SIZE, sort: 'updatedAt,desc' }))),
    ),
    { initialValue: LOADING as LoadState<PageResponse<ItinerarySummary>> },
  );

  protected readonly period = itineraryPeriod;
  protected readonly days = itineraryDays;
  /** Free text and planner data of a description (programmes of the travel planner open in the planner). */
  protected readonly trip = tripOf;

  constructor() {
    // Beyond the last page (after a deletion, edited URL): go to the last page.
    effect(() => {
      const s = this.state();
      if (s.status === 'success' && s.value.content.length === 0 && s.value.number > 0 && s.value.totalPages > 0) {
        const last = s.value.totalPages;
        void this.router.navigate([], { queryParams: { page: last > 1 ? last : null }, replaceUrl: true });
      }
    });
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
