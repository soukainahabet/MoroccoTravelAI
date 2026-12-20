import { HttpParams } from '@angular/common/http';

type QueryValue = string | number | boolean | null | undefined;

/**
 * Builds query parameters from a filter/pagination object, skipping unset values
 * (`null`, `undefined`, empty string) so that optional backend filters are simply omitted.
 */
export function toHttpParams<T extends { [K in keyof T]: QueryValue }>(query: T): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query) as [string, QueryValue][]) {
    if (value === null || value === undefined || value === '') {
      continue;
    }
    params = params.set(key, String(value));
  }
  return params;
}
