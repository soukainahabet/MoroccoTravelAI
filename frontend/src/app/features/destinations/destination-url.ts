import { ParamMap, Params } from '@angular/router';

import { isDestinationCategory } from '../../core/api/destination-category';
import { DestinationSearchQuery } from '../../core/api/destination-search';
import { PageRequest } from '../../core/api/page';

/**
 * The catalog state lives in the URL (single source of truth):
 * `/destinations?name=&city=&region=&category=&sort=&page=` — same parameter names as the API,
 * except `page`, which is 1-based in the URL and 0-based in the API.
 */

export const PAGE_SIZE = 12;

/** Sort options; values use the backend format `field,direction` on fields it allows. */
export const SORT_OPTIONS = [
  { value: 'name,asc', label: 'Nom (A → Z)' },
  { value: 'name,desc', label: 'Nom (Z → A)' },
  { value: 'city,asc', label: 'Ville (A → Z)' },
  { value: 'createdAt,desc', label: 'Ajouts récents' },
] as const;

export type DestinationSort = (typeof SORT_OPTIONS)[number]['value'];

/** Backend default sort, left out of the URL. */
export const DEFAULT_SORT: DestinationSort = 'name,asc';

export interface DestinationListParams {
  readonly query: DestinationSearchQuery;
  readonly sort: DestinationSort;
  /** 1-based page number, as shown to the user. */
  readonly page: number;
}

const URL_KEYS = ['name', 'city', 'region', 'category', 'sort', 'page'] as const;

export function isDestinationSort(value: unknown): value is DestinationSort {
  return SORT_OPTIONS.some((option) => option.value === value);
}

/** Reads the URL, dropping anything the API would reject or that is meaningless (never sends a 400-prone value). */
export function parseListParams(params: ParamMap): DestinationListParams {
  const text = (key: string) => params.get(key)?.trim() || undefined;
  const category = text('category');
  const sort = text('sort');
  const page = Number(text('page'));

  return {
    query: {
      name: text('name'),
      city: text('city'),
      region: text('region'),
      category: isDestinationCategory(category) ? category : undefined,
    },
    sort: isDestinationSort(sort) ? sort : DEFAULT_SORT,
    page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
  };
}

/** Canonical URL query params; `null` removes a parameter (used with `queryParamsHandling: 'merge'`). */
export function toQueryParams(params: DestinationListParams): Params {
  return {
    name: params.query.name ?? null,
    city: params.query.city ?? null,
    region: params.query.region ?? null,
    category: params.query.category ?? null,
    sort: params.sort === DEFAULT_SORT ? null : params.sort,
    page: params.page > 1 ? params.page : null,
  };
}

/** True when the URL differs from its canonical form (invalid, blank or default values). */
export function needsCanonicalUrl(raw: ParamMap, params: DestinationListParams): boolean {
  const canonical = toQueryParams(params);
  return URL_KEYS.some((key) => raw.get(key) !== (canonical[key] === null ? null : String(canonical[key])));
}

/** API pagination for a URL state: page converted from 1-based to 0-based. */
export function toPageRequest(params: DestinationListParams): PageRequest {
  return { page: params.page - 1, size: PAGE_SIZE, sort: params.sort };
}

export function hasActiveFilters(query: DestinationSearchQuery): boolean {
  return Object.values(query).some((value) => value !== undefined);
}

/** Link to a destination's detail page. */
export function destinationDetailLink(id: number): (string | number)[] {
  return ['/destinations', id];
}
