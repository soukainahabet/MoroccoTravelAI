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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, distinctUntilChanged, EMPTY, map, Observable, of, startWith, Subject, switchMap, tap } from 'rxjs';

import { Destination } from '../../../core/api/destination';
import { PageResponse } from '../../../core/api/page';
import { errorMessage } from '../../../core/http/api-error';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { DestinationService } from '../data-access/destination.service';
import { DestinationCard } from '../destination-card/destination-card';
import { DestinationFilters } from '../destination-filters/destination-filters';
import {
  DestinationListParams,
  hasActiveFilters,
  needsCanonicalUrl,
  parseListParams,
  toPageRequest,
  toQueryParams,
} from '../destination-url';

export type DestinationListState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'success'; readonly page: PageResponse<Destination> };

const LOADING: DestinationListState = { status: 'loading' };

const sameParams = (a: DestinationListParams, b: DestinationListParams) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Destinations catalog: the URL query params drive the search, sort and pagination. */
@Component({
  selector: 'mt-destination-list',
  imports: [DestinationFilters, DestinationCard, Pagination, RouterLink],
  templateUrl: './destination-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DestinationList {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(DestinationService);
  private readonly injector = inject(Injector);
  private readonly resultsHeading = viewChild<ElementRef<HTMLElement>>('resultsHeading');
  private readonly retry$ = new Subject<void>();

  /**
   * Valid params read from the URL; invalid or default values are corrected in the URL (replaceUrl).
   * Subscribed once, through the `params` signal, from which the loading pipeline is derived.
   */
  private readonly params$: Observable<DestinationListParams> = this.route.queryParamMap.pipe(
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

  protected readonly hasFilters = computed(() => hasActiveFilters(this.params().query));
  protected readonly skeletons = Array.from({ length: 6 }, (_, index) => index);

  private previousParams: DestinationListParams | null = null;

  protected update(params: DestinationListParams): void {
    this.navigate(params, false);
  }

  protected filterByCity(city: string): void {
    const params = this.params();
    this.navigate({ ...params, query: { ...params.query, city }, page: 1 }, false);
  }

  protected filterByRegion(region: string): void {
    const params = this.params();
    this.navigate({ ...params, query: { ...params.query, region }, page: 1 }, false);
  }

  protected resetFilters(): void {
    this.navigate({ ...this.params(), query: {}, page: 1 }, false);
  }

  protected retry(): void {
    this.retry$.next();
  }

  protected countLabel(page: PageResponse<Destination>): string {
    return page.totalElements === 1 ? '1 destination' : `${page.totalElements} destinations`;
  }

  private load(params: DestinationListParams): Observable<DestinationListState> {
    const pageChangeOnly =
      this.previousParams !== null &&
      this.previousParams.page !== params.page &&
      sameParams({ ...this.previousParams, page: 0 }, { ...params, page: 0 });
    this.previousParams = params;

    return this.service.search(params.query, toPageRequest(params)).pipe(
      switchMap((page): Observable<DestinationListState> => {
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
      catchError((error: unknown) => of<DestinationListState>({ status: 'error', message: errorMessage(error) })),
      startWith(LOADING),
    );
  }

  /** After a page change, bring keyboard and screen reader users back to the top of the results. */
  private focusResults(): void {
    afterNextRender(() => this.resultsHeading()?.nativeElement.focus(), { injector: this.injector });
  }

  private navigate(params: DestinationListParams, replaceUrl: boolean): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toQueryParams(params),
      queryParamsHandling: 'merge',
      replaceUrl,
    });
  }
}
