import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { Favorite } from '../../../core/api/favorite';
import { page } from '../../catalog/accommodations/accommodation.testing';
import { favorite, targetSummary } from '../../reservations/reservation.testing';
import { FavoriteService } from './favorite.service';

describe('FavoriteService', () => {
  let service: FavoriteService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/users/me/favorites`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(FavoriteService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists, adds and removes favourites', () => {
    service.list({ page: 1, size: 12, sort: 'createdAt,desc' }).subscribe();
    service.add({ kind: 'destination', id: 3 }).subscribe();
    service.add({ kind: 'listing', id: 8 }).subscribe();
    service.remove(21).subscribe();

    const list = http.expectOne((r) => r.method === 'GET' && r.url === base);
    expect(list.request.params.toString()).toBe('page=1&size=12&sort=createdAt,desc');
    list.flush(page([]));
    const [destination, listing] = http.match({ method: 'POST', url: base });
    expect(destination.request.body).toEqual({ destinationId: 3 });
    expect(listing.request.body).toEqual({ listingId: 8 });
    destination.flush(favorite(20, targetSummary('DESTINATION', 3)));
    listing.flush(favorite(21, targetSummary('RESTAURANT', 8)));
    http.expectOne({ method: 'DELETE', url: `${base}/21` }).flush(null);
  });

  it('finds the favourite of a target across pages, and tells a destination from a listing', () => {
    let found: Favorite | null | undefined;
    service.findFor({ kind: 'listing', id: 8 }).subscribe((value) => (found = value));

    const first = http.expectOne((r) => r.url === base);
    expect(first.request.params.toString()).toBe('page=0&size=100&sort=id,desc');
    // Destination 8 is not listing 8.
    first.flush(page([favorite(1, targetSummary('DESTINATION', 8))], 0, 150, 100));
    expect(found).toBeUndefined();

    const second = http.expectOne((r) => r.url === base);
    expect(second.request.params.get('page')).toBe('1');
    second.flush(page([favorite(2, targetSummary('ACTIVITY', 8))], 1, 150, 100));
    expect(found?.id).toBe(2);
  });

  it('returns null when the target is not a favourite', () => {
    let found: Favorite | null | undefined;
    service.findFor({ kind: 'destination', id: 3 }).subscribe((value) => (found = value));

    http.expectOne((r) => r.url === base).flush(page([favorite(1, targetSummary('ACCOMMODATION', 3))], 0, 1, 100));
    expect(found).toBeNull();
  });
});
