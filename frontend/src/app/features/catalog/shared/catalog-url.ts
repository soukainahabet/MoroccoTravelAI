import { ParamMap, Params } from '@angular/router';

import { PageRequest } from '../../../core/api/page';

/**
 * Generic URL state of a catalog list page (restaurants, activities, events), described by its filter fields.
 * The URL uses the API's parameter names, except `page`, which is 1-based in the URL and 0-based in the API.
 * Invalid values are dropped, so the API never receives a value it would reject.
 */

export type FilterValue = string | number;
export type CatalogQuery = Readonly<Record<string, FilterValue | undefined>>;

export interface FilterOption {
  readonly value: string;
  readonly label: string;
}

/**
 * - `text`: free text (trimmed, at most 150 characters);
 * - `price`: positive amount in MAD (at most 2 decimals);
 * - `select`: one of `options`;
 * - `destination`: a destination id, chosen among the destinations loaded from the API;
 * - `date`: calendar day `yyyy-MM-dd`.
 */
export type FilterKind = 'text' | 'price' | 'select' | 'destination' | 'date';

export interface FilterField {
  readonly key: string;
  readonly label: string;
  readonly kind: FilterKind;
  readonly placeholder?: string;
  readonly options?: readonly FilterOption[];
  /** First option of a select ("Toutes les catégories"). */
  readonly allLabel?: string;
  /** Text of the active-filter chip. */
  readonly chip: (value: FilterValue) => string;
}

export interface CatalogUrlConfig {
  readonly fields: readonly FilterField[];
  readonly sortOptions: readonly FilterOption[];
  /** Backend default sort, left out of the URL. */
  readonly defaultSort: string;
  readonly pageSize: number;
  /** Cross-field rule (e.g. end date after start date): returns an error message, or null. */
  readonly validate?: (query: CatalogQuery) => string | null;
}

export interface CatalogListParams {
  readonly query: CatalogQuery;
  readonly sort: string;
  /** 1-based page number, as shown to the user. */
  readonly page: number;
}

export const MAX_PRICE_LIMIT = 1_000_000;
const MAX_TEXT_LENGTH = 150;

function positiveInteger(raw: string): number | undefined {
  if (!/^\d{1,15}$/.test(raw)) {
    return undefined;
  }
  const value = Number(raw);
  return Number.isSafeInteger(value) && value >= 1 ? value : undefined;
}

/** Positive amount (comma or dot, at most 2 decimals), or undefined. */
export function parsePrice(raw: string): number | undefined {
  const text = raw.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return undefined;
  }
  const value = Number(text);
  return value > 0 && value <= MAX_PRICE_LIMIT ? value : undefined;
}

/** Real calendar day `yyyy-MM-dd` (rejects 2026-02-30), or undefined. */
export function parseIsoDate(raw: string): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) {
    return undefined;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? match[0]
    : undefined;
}

/** Validated value of one field from raw text (URL or form), or undefined. */
export function parseFieldValue(field: FilterField, raw: string | null | undefined): FilterValue | undefined {
  const text = raw?.trim();
  if (!text) {
    return undefined;
  }
  switch (field.kind) {
    case 'text':
      return text.slice(0, MAX_TEXT_LENGTH);
    case 'price':
      return parsePrice(text);
    case 'select':
      return field.options?.some((option) => option.value === text) ? text : undefined;
    case 'destination':
      return positiveInteger(text);
    case 'date':
      return parseIsoDate(text);
  }
}

export function parseCatalogParams(config: CatalogUrlConfig, params: ParamMap): CatalogListParams {
  const entries = config.fields.map((field) => [field.key, parseFieldValue(field, params.get(field.key))] as const);
  let query: CatalogQuery = Object.fromEntries(entries);
  if (config.validate?.(query)) {
    // An inconsistent combination (e.g. end before start) would be rejected by the API: keep the first value only.
    const last = [...config.fields].reverse().find((field) => query[field.key] !== undefined);
    query = last ? { ...query, [last.key]: undefined } : query;
  }
  const sort = params.get('sort')?.trim();
  const page = positiveInteger(params.get('page')?.trim() ?? '');
  return {
    query,
    sort: config.sortOptions.some((option) => option.value === sort) ? sort! : config.defaultSort,
    page: page ?? 1,
  };
}

/** Canonical URL query params; `null` removes a parameter (used with `queryParamsHandling: 'merge'`). */
export function toCatalogQueryParams(config: CatalogUrlConfig, params: CatalogListParams): Params {
  const query = Object.fromEntries(config.fields.map((field) => [field.key, params.query[field.key] ?? null]));
  return {
    ...query,
    sort: params.sort === config.defaultSort ? null : params.sort,
    page: params.page > 1 ? params.page : null,
  };
}

/** True when the URL differs from its canonical form (invalid, blank or default values). */
export function needsCanonicalCatalogUrl(config: CatalogUrlConfig, raw: ParamMap, params: CatalogListParams): boolean {
  const canonical = toCatalogQueryParams(config, params);
  return [...config.fields.map((field) => field.key), 'sort', 'page'].some(
    (key) => raw.get(key) !== (canonical[key] === null ? null : String(canonical[key])),
  );
}

export function toCatalogPageRequest(config: CatalogUrlConfig, params: CatalogListParams): PageRequest {
  return { page: params.page - 1, size: config.pageSize, sort: params.sort };
}

export function hasActiveCatalogFilters(query: CatalogQuery): boolean {
  return Object.values(query).some((value) => value !== undefined);
}

/** Select options from a label map (enum value → French label). */
export function optionsOf(labels: Readonly<Record<string, string>>): FilterOption[] {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}
