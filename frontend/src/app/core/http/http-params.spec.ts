import { PageRequest } from '../api/page';
import { toHttpParams } from './http-params';

describe('toHttpParams', () => {
  it('serializes set values', () => {
    const query: PageRequest & { maxPrice?: number; active?: boolean } = {
      page: 0,
      size: 20,
      sort: 'name,asc',
      maxPrice: 450.5,
      active: false,
    };

    expect(toHttpParams(query).toString()).toBe(
      'page=0&size=20&sort=name,asc&maxPrice=450.5&active=false',
    );
  });

  it('skips null, undefined and empty values', () => {
    const query: { name?: string | null; city?: string; region?: string } = {
      name: null,
      city: undefined,
      region: '',
    };

    expect(toHttpParams(query).keys()).toEqual([]);
  });
});
