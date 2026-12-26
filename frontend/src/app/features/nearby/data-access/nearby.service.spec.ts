import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { NearbyService } from './nearby.service';

describe('NearbyService', () => {
  let http: HttpTestingController;
  let service: NearbyService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(NearbyService);
  });

  afterEach(() => http.verify());

  it('sends the rounded position, the radius and the selected types', async () => {
    const result = firstValueFrom(
      service.search({ latitude: 31.626, longitude: -7.989, radiusKm: 5, types: ['RESTAURANT', 'EVENT'] }),
    );
    const request = http.expectOne((req) => req.url === `${environment.apiBaseUrl}/nearby`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('latitude')).toBe('31.626');
    expect(request.request.params.get('longitude')).toBe('-7.989');
    expect(request.request.params.get('radiusKm')).toBe('5');
    expect(request.request.params.get('types')).toBe('RESTAURANT,EVENT');
    expect(request.request.params.has('limit')).toBe(false);
    request.flush({ places: [] });
    expect((await result).places).toEqual([]);
  });

  it('omits optional parameters (server defaults: 10 km, 20 places, every type)', () => {
    void firstValueFrom(service.search({ latitude: 31.626, longitude: -7.989, types: [] }));
    const request = http.expectOne((req) => req.url === `${environment.apiBaseUrl}/nearby`);
    expect(request.request.params.keys()).toEqual(['latitude', 'longitude']);
    request.flush({ places: [] });
  });
});
