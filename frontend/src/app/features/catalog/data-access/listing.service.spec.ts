import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { ListingService } from './listing.service';

describe('ListingService', () => {
  let service: ListingService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ListingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('calls the public catalog endpoint of each type with the destination filter and pagination', () => {
    const page = { page: 0, size: 3, sort: 'name,asc' };
    service.accommodations({ destinationId: 4 }, page).subscribe();
    service.restaurants({ destinationId: 4 }, page).subscribe();
    service.activities({ destinationId: 4 }, page).subscribe();

    for (const type of ['accommodations', 'restaurants', 'activities']) {
      const req = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/${type}`);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.toString()).toBe('destinationId=4&page=0&size=3&sort=name,asc');
      req.flush({});
    }
  });

  it('omits unset filters', () => {
    service.activities({ name: 'quad', city: undefined }, { page: 1 }).subscribe();

    const req = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/activities`);
    expect(req.request.params.toString()).toBe('name=quad&page=1');
    req.flush({});
  });

  it('sends the accommodation filters with their API names', () => {
    service
      .accommodations(
        { name: 'riad', destinationId: 2, accommodationType: 'RIAD', minStars: 3, maxPrice: 900 },
        { page: 1, size: 12, sort: 'pricePerNight,asc' },
      )
      .subscribe();

    const req = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/accommodations`);
    expect(req.request.params.toString()).toBe(
      'name=riad&destinationId=2&accommodationType=RIAD&minStars=3&maxPrice=900&page=1&size=12&sort=pricePerNight,asc',
    );
    req.flush({});
  });

  it('reads one accommodation and the media of a listing', () => {
    service.accommodation(5).subscribe();
    service.media(5).subscribe();

    for (const url of [`${environment.apiBaseUrl}/accommodations/5`, `${environment.apiBaseUrl}/listings/5/media`]) {
      const req = http.expectOne(url);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.keys()).toEqual([]);
      req.flush({});
    }
  });
});

