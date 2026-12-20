import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { DestinationService } from './destination.service';

describe('DestinationService', () => {
  let service: DestinationService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/destinations`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(DestinationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('calls GET /api/destinations when there is no criterion', () => {
    service.search({}, { page: 0, size: 12, sort: 'name,asc' }).subscribe();

    const req = http.expectOne((r) => r.url === base);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.toString()).toBe('page=0&size=12&sort=name,asc');
    req.flush({ content: [], number: 0, size: 12, totalElements: 0, totalPages: 0, first: true, last: true });
  });

  it('ignores criteria that are present but blank', () => {
    service.search({ name: '  ', city: undefined }, { page: 0, size: 12 }).subscribe();

    http.expectOne((r) => r.url === base).flush({});
  });

  it('calls GET /api/destinations/search with the criteria and the pagination', () => {
    service
      .search({ name: 'marr', city: 'Marrakech', region: 'Marrakech-Safi', category: 'CITY' }, { page: 2, size: 12, sort: 'city,asc' })
      .subscribe();

    const req = http.expectOne((r) => r.url === `${base}/search`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.toString()).toBe(
      'name=marr&city=Marrakech&region=Marrakech-Safi&category=CITY&page=2&size=12&sort=city,asc',
    );
    req.flush({});
  });

  it('only sends parameters accepted by the API', () => {
    service.search({ category: 'DESERT' }, { page: 0, size: 12, sort: 'createdAt,desc' }).subscribe();

    const req = http.expectOne((r) => r.url === `${base}/search`);
    expect(req.request.params.keys()).toEqual(['category', 'page', 'size', 'sort']);
    req.flush({});
  });

  it('reads one destination, its media and its weather by id', () => {
    service.getById(7).subscribe();
    service.media(7).subscribe();
    service.weather(7).subscribe();

    for (const url of [`${base}/7`, `${base}/7/media`, `${base}/7/weather`]) {
      const req = http.expectOne(url);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.keys()).toEqual([]);
      req.flush({});
    }
  });
});
