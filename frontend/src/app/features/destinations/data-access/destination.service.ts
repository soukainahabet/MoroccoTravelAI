import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { Destination } from '../../../core/api/destination';
import { Media } from '../../../core/api/media';
import { DestinationSearchQuery } from '../../../core/api/destination-search';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { toHttpParams } from '../../../core/http/http-params';
import { Weather } from '../../../core/api/weather';

/** Read access to destinations (public endpoints). */
@Injectable({ providedIn: 'root' })
export class DestinationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/destinations`;

  /**
   * Paginated destinations: `GET /api/destinations` without criteria, `GET /api/destinations/search` otherwise.
   * Both endpoints share the same pagination and sort rules; `page.page` is 0-based, as in the API.
   */
  search(query: DestinationSearchQuery, page: PageRequest): Observable<PageResponse<Destination>> {
    const hasCriteria = Object.values(query).some((value) => typeof value === 'string' && value.trim() !== '');
    const url = hasCriteria ? `${this.baseUrl}/search` : this.baseUrl;
    return this.http.get<PageResponse<Destination>>(url, { params: toHttpParams({ ...query, ...page }) });
  }

  /** `GET /api/destinations/{id}`: 404 when it does not exist. */
  getById(id: number): Observable<Destination> {
    return this.http.get<Destination>(`${this.baseUrl}/${id}`);
  }

  /** `GET /api/destinations/{id}/media`: photos and videos, unpaginated (50 at most). */
  media(id: number): Observable<Media[]> {
    return this.http.get<Media[]>(`${this.baseUrl}/${id}/media`);
  }

  /** `GET /api/destinations/{id}/weather`: 422 without GPS coordinates, 503 when the provider is unavailable. */
  weather(id: number): Observable<Weather> {
    return this.http.get<Weather>(`${this.baseUrl}/${id}/weather`);
  }
}
