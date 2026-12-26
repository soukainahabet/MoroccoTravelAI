import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { WeatherService } from './weather.service';

describe('WeatherService', () => {
  it('calls GET /api/weather with the rounded coordinates', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);

    const result = firstValueFrom(TestBed.inject(WeatherService).atPosition({ latitude: 31.63, longitude: -7.99 }));
    const request = http.expectOne((req) => req.url === `${environment.apiBaseUrl}/weather`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('latitude')).toBe('31.63');
    expect(request.request.params.get('longitude')).toBe('-7.99');
    expect(request.request.params.keys()).toEqual(['latitude', 'longitude']);
    request.flush({ source: 'Open-Meteo' });

    expect((await result).source).toBe('Open-Meteo');
    http.verify();
  });
});
