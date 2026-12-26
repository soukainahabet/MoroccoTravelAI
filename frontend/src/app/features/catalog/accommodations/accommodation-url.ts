import { ParamMap, Params } from '@angular/router';

import { AccommodationQuery, isAccommodationType } from '../../../core/api/listing';
import { PageRequest } from '../../../core/api/page';

/**
 * The accommodations catalog state lives in the URL (single source of truth):
 * `/catalog/accommodations?name=&destinationId=&accommodationType=&minStars=&maxPrice=&sort=&page=` —
 * same parameter names as `GET /api/accommodations`, except `page`, 1-based in the URL and 0-based in the API.
 */

export const PAGE_SIZE = 12;

/** Highest price accepted in the filter (MAD per night): keeps absurd URL values out of the request. */
export const MAX_PRICE_LIMIT = 1_000_000;

/** Sort options; values use the backend format `field,direction` on fields it allows. */
export const SORT_OPTIONS = [
  { value: 'name,asc', label: 'Nom (A → Z)' },
  { value: 'name,desc', label: 'Nom (Z → A)' },
  { value: 'pricePerNight,asc', label: 'Prix croissant' },
  { value: 'pricePerNight,desc', label: 'Prix décroissant' },
  { value: 'starRating,desc', label: 'Nombre d’étoiles' },
  { value: 'createdAt,desc', label: 'Ajouts récents' },
] as const;

export type AccommodationSort = (typeof SORT_OPTIONS)[number]['value'];

/** Backend default sort, left out of the URL. */
export const DEFAULT_SORT: AccommodationSort = 'name,asc';

/** Star ratings offered by the "minimum stars" filter (the backend stores 1 to 5). */
export const STAR_OPTIONS = [1, 2, 3, 4, 5] as const;

export interface AccommodationListParams {
  readonly query: AccommodationQuery;
  readonly sort: AccommodationSort;
  /** 1-based page number, as shown to the user. */
  readonly page: number;
}

const URL_KEYS = ['name', 'destinationId', 'accommodationType', 'minStars', 'maxPrice', 'sort', 'page'] as const;

export function isAccommodationSort(value: unknown): value is AccommodationSort {
  return SORT_OPTIONS.some((option) => option.value === value);
}

/** Positive whole number written in plain digits ("12"), or undefined. */
function positiveInteger(raw: string | undefined): number | undefined {
  if (!raw || !/^\d{1,15}$/.test(raw)) {
    return undefined;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= 1 ? value : undefined;
}

/** Validates a maximum price typed by the user or read from the URL (MAD, at most 2 decimals). */
export function parseMaxPrice(raw: string | number | null | undefined): number | undefined {
  const text = String(raw ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return undefined;
  }
  const value = Number(text);
  return value > 0 && value <= MAX_PRICE_LIMIT ? value : undefined;
}

/** Reads the URL, dropping anything the API would reject or that is meaningless. */
export function parseListParams(params: ParamMap): AccommodationListParams {
  const text = (key: string) => params.get(key)?.trim() || undefined;
  const type = text('accommodationType');
  const minStars = positiveInteger(text('minStars'));
  const sort = text('sort');

  return {
    query: {
      name: text('name'),
      destinationId: positiveInteger(text('destinationId')),
      accommodationType: isAccommodationType(type) ? type : undefined,
      minStars: minStars !== undefined && minStars <= 5 ? minStars : undefined,
      maxPrice: parseMaxPrice(text('maxPrice')),
    },
    sort: isAccommodationSort(sort) ? sort : DEFAULT_SORT,
    page: positiveInteger(text('page')) ?? 1,
  };
}

/** Canonical URL query params; `null` removes a parameter (used with `queryParamsHandling: 'merge'`). */
export function toQueryParams(params: AccommodationListParams): Params {
  const { name, destinationId, accommodationType, minStars, maxPrice } = params.query;
  return {
    name: name ?? null,
    destinationId: destinationId ?? null,
    accommodationType: accommodationType ?? null,
    minStars: minStars ?? null,
    maxPrice: maxPrice ?? null,
    sort: params.sort === DEFAULT_SORT ? null : params.sort,
    page: params.page > 1 ? params.page : null,
  };
}

/** True when the URL differs from its canonical form (invalid, blank or default values). */
export function needsCanonicalUrl(raw: ParamMap, params: AccommodationListParams): boolean {
  const canonical = toQueryParams(params);
  return URL_KEYS.some((key) => raw.get(key) !== (canonical[key] === null ? null : String(canonical[key])));
}

/** API pagination for a URL state: page converted from 1-based to 0-based. */
export function toPageRequest(params: AccommodationListParams): PageRequest {
  return { page: params.page - 1, size: PAGE_SIZE, sort: params.sort };
}

export function hasActiveFilters(query: AccommodationQuery): boolean {
  return Object.values(query).some((value) => value !== undefined);
}

/** Link to an accommodation's detail page. */
export function accommodationDetailLink(id: number): (string | number)[] {
  return ['/catalog/accommodations', id];
}
