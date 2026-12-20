import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Weather } from '../api/weather';
import { GeoPosition } from '../geo/geolocation.service';

/** Weather around a position (the per-destination weather stays in `DestinationService.weather`). */
@Injectable({ providedIn: 'root' })
export class WeatherService {
  private readonly http = inject(HttpClient);

  /**
   * `GET /api/weather?latitude&longitude` (public): 400 outside Morocco or invalid coordinates, 503 when the provider
   * is unavailable. Send rounded coordinates only (see `GeolocationService`).
   */
  atPosition(position: GeoPosition): Observable<Weather> {
    return this.http.get<Weather>(`${environment.apiBaseUrl}/weather`, {
      params: { latitude: position.latitude, longitude: position.longitude },
    });
  }
}
