import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, distinctUntilChanged, EMPTY, map, Observable, of, startWith, Subject, switchMap, tap } from 'rxjs';

import { Accommodation } from '../../../../core/api/listing';
import { PageResponse } from '../../../../core/api/page';
import { errorMessage } from '../../../../core/http/api-error';
import { LOADING as LOADING_STATE, toLoadState } from '../../../../core/http/load-state';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { DestinationService } from '../../../destinations/data-access/destination.service';
import { ListingService } from '../../data-access/listing.service';
import { AccommodationCard } from '../accommodation-card/accommodation-card';
import { AccommodationFilters } from '../accommodation-filters/accommodation-filters';
import {
  AccommodationListParams,
  hasActiveFilters,
  needsCanonicalUrl,
  parseListParams,
  toPageRequest,
  toQueryParams,
} from '../accommodation-url';

export type AccommodationListState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'success'; readonly page: PageResponse<Accommodation> };

const LOADING: AccommodationListState = { status: 'loading' };

/** Destinations offered in the destination filter: the API's largest page, by name. */
export const DESTINATION_OPTIONS_PAGE = { page: 0, size: 100, sort: 'name,asc' } as const;

const sameParams = (a: AccommodationListParams, b: AccommodationListParams) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Accommodations catalog: the URL query params drive the search, filters, sort and pagination. */
@Component({
  selector: 'mt-accommodation-list',
  imports: [AccommodationFilters, AccommodationCard, Pagination],
  templateUrl: './accommodation-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class AccommodationList {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly listings = inject(ListingService);
  private readonly injector = inject(Injector);
  private readonly resultsHeading = viewChild<ElementRef<HTMLElement>>('resultsHeading');
  private readonly retry$ = new Subject<void>();

  /** Valid params read from the URL; invalid or default values are corrected in the URL (replaceUrl). */
  private readonly params$: Observable<AccommodationListParams> = this.route.queryParamMap.pipe(
    map((raw) => ({ raw, params: parseListParams(raw) })),
    tap(({ raw, params }) => {
      if (needsCanonicalUrl(raw, params)) {
        this.navigate(params, true);
      }
    }),
    map(({ params }) => params),
    distinctUntilChanged(sameParams),
  );

  protected readonly params = toSignal(this.params$, { requireSync: true });

  protected readonly state = toSignal(
    toObservable(this.params).pipe(
      switchMap((params) => this.retry$.pipe(startWith(undefined), map(() => params))),
      switchMap((params) => this.load(params)),
    ),
    { initialValue: LOADING },
  );

  /** Options of the destination filter; the catalog itself works without them. */
  private readonly destinationOptions = toSignal(
    toLoadState(inject(DestinationService).search({}, DESTINATION_OPTIONS_PAGE)),
    { initialValue: LOADING_STATE },
  );
  protected readonly destinations = computed(() => {
    const options = this.destinationOptions();
    return options.status === 'success' ? options.value.content : [];
  });
  protected readonly destinationsUnavailable = computed(() => this.destinationOptions().status === 'error');

  protected readonly hasFilters = computed(() => hasActiveFilters(this.params().query));
  protected readonly skeletons = Array.from({ length: 6 }, (_, index) => index);

  private previousParams: AccommodationListParams | null = null;

  protected update(params: AccommodationListParams): void {
    this.navigate(params, false);
  }

  protected resetFilters(): void {
    this.navigate({ ...this.params(), query: {}, page: 1 }, false);
  }

  protected retry(): void {
    this.retry$.next();
  }

  protected countLabel(page: PageResponse<Accommodation>): string {
    return page.totalElements === 1 ? '1 hébergement' : `${page.totalElements} hébergements`;
  }

  private load(params: AccommodationListParams): Observable<AccommodationListState> {
    const pageChangeOnly =
      this.previousParams !== null &&
      this.previousParams.page !== params.page &&
      sameParams({ ...this.previousParams, page: 0 }, { ...params, page: 0 });
    this.previousParams = params;

    return this.listings.accommodations(params.query, toPageRequest(params)).pipe(
      switchMap((page): Observable<AccommodationListState> => {
        const lastPage = Math.max(page.totalPages, 1);
        if (params.page > lastPage) {
          // Beyond the last page (bookmark, data removed…): go to the last existing page.
          this.navigate({ ...params, page: lastPage }, true);
          return EMPTY;
        }
        if (pageChangeOnly) {
          this.focusResults();
        }
        return of({ status: 'success', page });
      }),
      catchError((error: unknown) => of<AccommodationListState>({ status: 'error', message: errorMessage(error) })),
      startWith(LOADING),
    );
  }

  /** After a page change, bring keyboard and screen reader users back to the top of the results. */
  private focusResults(): void {
    afterNextRender(() => this.resultsHeading()?.nativeElement.focus(), { injector: this.injector });
  }

  private navigate(params: AccommodationListParams, replaceUrl: boolean): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toQueryParams(params),
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }
}
