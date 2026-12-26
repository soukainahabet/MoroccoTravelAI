import { convertToParamMap } from '@angular/router';

import {
  AccommodationListParams,
  hasActiveFilters,
  needsCanonicalUrl,
  parseListParams,
  parseMaxPrice,
  SORT_OPTIONS,
  toPageRequest,
  toQueryParams,
} from './accommodation-url';

const parse = (params: Record<string, string>) => parseListParams(convertToParamMap(params));

describe('accommodation URL state', () => {
  it('reads every valid filter, the sort and the 1-based page', () => {
    expect(
      parse({
        name: ' riad ',
        destinationId: '7',
        accommodationType: 'RIAD',
        minStars: '4',
        maxPrice: '850.5',
        sort: 'pricePerNight,asc',
        page: '3',
      }),
    ).toEqual({
      query: { name: 'riad', destinationId: 7, accommodationType: 'RIAD', minStars: 4, maxPrice: 850.5 },
      sort: 'pricePerNight,asc',
      page: 3,
    });
  });

  it('drops values the API would reject or that make no sense', () => {
    expect(
      parse({
        name: '   ',
        destinationId: '-2',
        accommodationType: 'CASTLE',
        minStars: '6',
        maxPrice: '-10',
        sort: 'city,asc',
        page: '0',
      }),
    ).toEqual({ query: { name: undefined, destinationId: undefined, accommodationType: undefined, minStars: undefined, maxPrice: undefined }, sort: 'name,asc', page: 1 });
    expect(parse({ destinationId: '1.5', minStars: '2.5', page: 'abc' }).query).toMatchObject({ destinationId: undefined, minStars: undefined });
  });

  it('only offers sorts allowed by the backend for accommodations', () => {
    const allowed = ['id', 'name', 'createdAt', 'updatedAt', 'pricePerNight', 'starRating'];
    for (const option of SORT_OPTIONS) {
      expect(allowed, option.value).toContain(option.value.split(',')[0]);
    }
  });

  it('validates the maximum price (positive, at most two decimals, comma accepted)', () => {
    expect(parseMaxPrice('800')).toBe(800);
    expect(parseMaxPrice(' 99,90 ')).toBe(99.9);
    for (const raw of ['', '0', '-5', 'abc', '1e3', '10.123', '2000000', null, undefined]) {
      expect(parseMaxPrice(raw), String(raw)).toBeUndefined();
    }
  });

  it('writes a canonical URL without defaults and converts the page for the API', () => {
    const params: AccommodationListParams = { query: { minStars: 3, maxPrice: 500 }, sort: 'name,asc', page: 1 };
    expect(toQueryParams(params)).toEqual({
      name: null,
      destinationId: null,
      accommodationType: null,
      minStars: 3,
      maxPrice: 500,
      sort: null,
      page: null,
    });
    expect(toPageRequest({ ...params, page: 2, sort: 'starRating,desc' })).toEqual({ page: 1, size: 12, sort: 'starRating,desc' });
  });

  it('detects URLs to correct', () => {
    const raw = convertToParamMap({ minStars: '9', sort: 'name,asc' });
    expect(needsCanonicalUrl(raw, parseListParams(raw))).toBe(true);
    const clean = convertToParamMap({ minStars: '3', maxPrice: '500' });
    expect(needsCanonicalUrl(clean, parseListParams(clean))).toBe(false);
  });

  it('knows when a filter is active', () => {
    expect(hasActiveFilters({})).toBe(false);
    expect(hasActiveFilters({ destinationId: 2 })).toBe(true);
  });
});
