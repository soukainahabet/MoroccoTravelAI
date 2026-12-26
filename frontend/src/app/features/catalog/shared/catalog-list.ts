import { afterNextRender, computed, inject, Injector, Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, distinctUntilChanged, EMPTY, map, Observable, of, startWith, Subject, switchMap, tap } from 'rxjs';

import { Destination } from '../../../core/api/destination';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { errorMessage } from '../../../core/http/api-error';
import { LOADING, toLoadState } from '../../../core/http/load-state';
import { DestinationService } from '../../destinations/data-access/destination.service';
import {
  CatalogListParams,
  CatalogQuery,
  CatalogUrlConfig,
  hasActiveCatalogFilters,
  needsCanonicalCatalogUrl,
  parseCatalogParams,
  toCatalogPageRequest,
  toCatalogQueryParams,
} from './catalog-url';
import { CatalogListState } from './catalog-results';

/** Destinations offered in a destination filter: the API's largest page, by name. */
export const DESTINATION_OPTIONS_PAGE = { page: 0, size: 100, sort: 'name,asc' } as const;

export interface CatalogList<T> {
  readonly params: Signal<CatalogListParams>;
  readonly state: Signal<CatalogListState<T>>;
  readonly hasFilters: Signal<boolean>;
  readonly destinations: Signal<readonly Destination[]>;
  readonly destinationsUnavailable: Signal<boolean>;
  update(params: CatalogListParams): void;
  resetFilters(): void;
  retry(): void;
}

const sameParams = (a: CatalogListParams, b: CatalogListParams) => JSON.stringify(a) === JSON.stringify(b);

/**
 * State of a catalog list page, driven by the URL query params (call from a field initializer).
 * Invalid or default values are corrected in the URL; a page beyond the last one goes to the last page;
 * after a page change only, `onPageChange` runs once the new results are rendered (focus management).
 */
export function catalogList<T>(
  config: CatalogUrlConfig,
  fetch: (query: CatalogQuery, page: PageRequest) => Observable<PageResponse<T>>,
  onPageChange: () => void,
): CatalogList<T> {
  const route = inject(ActivatedRoute);
  const router = inject(Router);
  const injector = inject(Injector);
  const retry$ = new Subject<void>();
  let previous: CatalogListParams | null = null;

  const navigate = (params: CatalogListParams, replaceUrl: boolean) =>
    void router.navigate([], {
      relativeTo: route,
      queryParams: toCatalogQueryParams(config, params),
      queryParamsHandling: 'merge',
      replaceUrl,
    });

  const params = toSignal(
    route.queryParamMap.pipe(
      map((raw) => ({ raw, params: parseCatalogParams(config, raw) })),
      tap(({ raw, params }) => {
        if (needsCanonicalCatalogUrl(config, raw, params)) {
          navigate(params, true);
        }
      }),
      map(({ params }) => params),
      distinctUntilChanged(sameParams),
    ),
    { requireSync: true },
  );

  const load = (current: CatalogListParams): Observable<CatalogListState<T>> => {
    const pageChangeOnly =
      previous !== null && previous.page !== current.page && sameParams({ ...previous, page: 0 }, { ...current, page: 0 });
    previous = current;
    return fetch(current.query, toCatalogPageRequest(config, current)).pipe(
      switchMap((page): Observable<CatalogListState<T>> => {
        const lastPage = Math.max(page.totalPages, 1);
        if (current.page > lastPage) {
          navigate({ ...current, page: lastPage }, true);
          return EMPTY;
        }
        if (pageChangeOnly) {
          afterNextRender(onPageChange, { injector });
        }
        return of({ status: 'success', page });
      }),
      catchError((error: unknown) => of<CatalogListState<T>>({ status: 'error', message: errorMessage(error) })),
      startWith<CatalogListState<T>>({ status: 'loading' }),
    );
  };

  const state = toSignal(
    toObservable(params).pipe(
      switchMap((current) => retry$.pipe(startWith(undefined), map(() => current))),
      switchMap(load),
    ),
    { initialValue: { status: 'loading' } as CatalogListState<T> },
  );

  const hasDestinationField = config.fields.some((field) => field.kind === 'destination');
  const destinationOptions = toSignal(
    hasDestinationField ? toLoadState(inject(DestinationService).search({}, DESTINATION_OPTIONS_PAGE)) : of(LOADING),
    { initialValue: LOADING },
  );

  return {
    params,
    state,
    hasFilters: computed(() => hasActiveCatalogFilters(params().query)),
    destinations: computed(() => {
      const options = destinationOptions();
      return options.status === 'success' ? options.value.content : [];
    }),
    destinationsUnavailable: computed(() => destinationOptions().status === 'error'),
    update: (next) => navigate(next, false),
    resetFilters: () => navigate({ ...params(), query: {}, page: 1 }, false),
    retry: () => retry$.next(),
  };
}
