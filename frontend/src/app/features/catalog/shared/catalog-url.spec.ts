import { convertToParamMap } from '@angular/router';

import { EVENT_URL } from '../events/event-config';
import { RESTAURANT_URL } from '../restaurants/restaurant-config';
import {
  needsCanonicalCatalogUrl,
  parseCatalogParams,
  parseIsoDate,
  parsePrice,
  toCatalogPageRequest,
  toCatalogQueryParams,
} from './catalog-url';

const parse = (config = EVENT_URL, params: Record<string, string> = {}) => parseCatalogParams(config, convertToParamMap(params));

describe('catalog URL state', () => {
  it('reads valid values of every field kind', () => {
    expect(
      parse(EVENT_URL, {
        name: ' gnaoua ',
        from: '2027-06-01',
        to: '2027-06-30',
        destinationId: '4',
        eventCategory: 'FESTIVAL',
        sort: 'name,asc',
        page: '2',
      }),
    ).toEqual({
      query: { name: 'gnaoua', from: '2027-06-01', to: '2027-06-30', destinationId: 4, eventCategory: 'FESTIVAL' },
      sort: 'name,asc',
      page: 2,
    });
  });

  it('drops invalid values, unknown options and sorts the backend would reject', () => {
    expect(
      parse(EVENT_URL, { from: '2027-02-30', destinationId: '0', eventCategory: 'RAVE', sort: 'city,asc', page: '-1' }),
    ).toEqual({
      query: { name: undefined, from: undefined, to: undefined, destinationId: undefined, eventCategory: undefined },
      sort: 'startDate,asc',
      page: 1,
    });
    expect(parse(RESTAURANT_URL, { priceRange: 'CHEAP', cuisine: '  ' }).query).toMatchObject({
      priceRange: undefined,
      cuisine: undefined,
    });
  });

  it('never sends an end date before the start date (the API answers 400)', () => {
    expect(parse(EVENT_URL, { from: '2027-06-10', to: '2027-06-01' }).query).toMatchObject({ from: '2027-06-10', to: undefined });
  });

  it('parses prices and dates strictly', () => {
    expect(parsePrice('49,90')).toBe(49.9);
    expect(parsePrice('0')).toBeUndefined();
    expect(parsePrice('1e3')).toBeUndefined();
    expect(parseIsoDate('2028-02-29')).toBe('2028-02-29');
    expect(parseIsoDate('2027-02-29')).toBeUndefined();
    expect(parseIsoDate('29/02/2028')).toBeUndefined();
  });

  it('writes canonical URLs and 0-based API pages', () => {
    const params = parse(EVENT_URL, { eventCategory: 'SPORT', page: '3' });
    expect(toCatalogQueryParams(EVENT_URL, params)).toEqual({
      name: null,
      from: null,
      to: null,
      destinationId: null,
      eventCategory: 'SPORT',
      sort: null,
      page: 3,
    });
    expect(toCatalogPageRequest(EVENT_URL, params)).toEqual({ page: 2, size: 12, sort: 'startDate,asc' });

    const raw = convertToParamMap({ eventCategory: 'SPORT', sort: 'startDate,asc' });
    expect(needsCanonicalCatalogUrl(EVENT_URL, raw, parseCatalogParams(EVENT_URL, raw))).toBe(true);
  });

  it('only offers sorts allowed by the backend for each type', () => {
    const common = ['id', 'name', 'createdAt', 'updatedAt'];
    const allowed = { restaurants: [...common, 'averagePrice'], events: [...common, 'startDate', 'endDate', 'price'] };
    RESTAURANT_URL.sortOptions.forEach((o) => expect(allowed.restaurants).toContain(o.value.split(',')[0]));
    EVENT_URL.sortOptions.forEach((o) => expect(allowed.events).toContain(o.value.split(',')[0]));
  });
});
