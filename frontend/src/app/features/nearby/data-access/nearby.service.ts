import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { NearbyQuery, NearbyResponse } from '../../../core/api/nearby';

/** Places of the real catalog around a position (public `GET /api/nearby`). */
@Injectable({ providedIn: 'root' })
export class NearbyService {
  private readonly http = inject(HttpClient);

  /** 400 outside Morocco or for invalid parameters; send rounded coordinates only (see `GeolocationService`). */
  search(query: NearbyQuery): Observable<NearbyResponse> {
    let params = new HttpParams().set('latitude', query.latitude).set('longitude', query.longitude);
    if (query.radiusKm !== undefined) params = params.set('radiusKm', query.radiusKm);
    if (query.limit !== undefined) params = params.set('limit', query.limit);
    if (query.types && query.types.length > 0) params = params.set('types', query.types.join(','));
    return this.http.get<NearbyResponse>(`${environment.apiBaseUrl}/nearby`, { params });
  }
}
