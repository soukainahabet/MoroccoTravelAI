import { convertToParamMap } from '@angular/router';

import {
  DEFAULT_SORT,
  destinationDetailLink,
  hasActiveFilters,
  needsCanonicalUrl,
  PAGE_SIZE,
  parseListParams,
  toPageRequest,
  toQueryParams,
} from './destination-url';

describe('destination-url', () => {
  const parse = (params: Record<string, string>) => parseListParams(convertToParamMap(params));

  describe('parseListParams', () => {
    it('uses defaults for an empty URL', () => {
      expect(parse({})).toEqual({ query: {}, sort: DEFAULT_SORT, page: 1 });
      expect(parse({}).query).toEqual({ name: undefined, city: undefined, region: undefined, category: undefined });
    });

    it('reads every supported parameter and trims text', () => {
      expect(
        parse({ name: ' marr ', city: 'Fès', region: 'Fès-Meknès', category: 'MEDINA', sort: 'city,asc', page: '3' }),
      ).toEqual({
        query: { name: 'marr', city: 'Fès', region: 'Fès-Meknès', category: 'MEDINA' },
        sort: 'city,asc',
        page: 3,
      });
    });

    it.each([['FOO'], ['beach'], ['']])('ignores the invalid category %j (the API would answer 400)', (category) => {
      expect(parse({ category }).query.category).toBeUndefined();
    });

    it.each([['price,asc'], ['name'], ['name,up']])('falls back to the default sort for %j', (sort) => {
      expect(parse({ sort }).sort).toBe(DEFAULT_SORT);
    });

    it.each([['0'], ['-2'], ['abc'], ['1.5'], ['1e3x'], ['99999999999999999999']])(
      'falls back to page 1 for %j',
      (page) => {
        expect(parse({ page }).page).toBe(1);
      },
    );

    it('treats blank text as absent', () => {
      expect(parse({ name: '   ', city: '' }).query).toEqual({
        name: undefined,
        city: undefined,
        region: undefined,
        category: undefined,
      });
    });
  });

  describe('toPageRequest', () => {
    it('converts the 1-based URL page to the 0-based API page', () => {
      expect(toPageRequest(parse({ page: '1' }))).toEqual({ page: 0, size: PAGE_SIZE, sort: 'name,asc' });
      expect(toPageRequest(parse({ page: '4', sort: 'createdAt,desc' }))).toEqual({
        page: 3,
        size: 12,
        sort: 'createdAt,desc',
      });
    });
  });

  describe('toQueryParams / needsCanonicalUrl', () => {
    it('omits defaults and blank values from the URL', () => {
      expect(toQueryParams(parse({ name: 'marr', sort: 'name,asc', page: '1' }))).toEqual({
        name: 'marr',
        city: null,
        region: null,
        category: null,
        sort: null,
        page: null,
      });
    });

    it('accepts an already canonical URL', () => {
      const raw = convertToParamMap({ name: 'marr', category: 'DESERT', sort: 'city,asc', page: '2' });
      expect(needsCanonicalUrl(raw, parseListParams(raw))).toBe(false);
      expect(needsCanonicalUrl(convertToParamMap({}), parse({}))).toBe(false);
    });

    it.each([[{ page: '1' }], [{ page: 'abc' }], [{ category: 'FOO' }], [{ sort: 'name,asc' }], [{ name: ' marr ' }]])(
      'flags %j for correction',
      (params) => {
        const raw = convertToParamMap(params);
        expect(needsCanonicalUrl(raw, parseListParams(raw))).toBe(true);
      },
    );
  });

  it('detects active filters', () => {
    expect(hasActiveFilters(parse({}).query)).toBe(false);
    expect(hasActiveFilters(parse({ sort: 'city,asc', page: '2' }).query)).toBe(false);
    expect(hasActiveFilters(parse({ region: 'Souss-Massa' }).query)).toBe(true);
  });

  it('builds the detail link', () => {
    expect(destinationDetailLink(42)).toEqual(['/destinations', 42]);
  });
});
