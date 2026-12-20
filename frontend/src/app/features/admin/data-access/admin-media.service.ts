import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { MediaRequest, MediaTarget } from '../../../core/api/admin';
import { Media } from '../../../core/api/media';

/** Photos and videos (URLs) of a destination or a listing: `/api/{destinations|listings}/{id}/media`, `/api/media/{id}`. */
@Injectable({ providedIn: 'root' })
export class AdminMediaService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiBaseUrl;

  list(target: MediaTarget): Observable<Media[]> {
    return this.http.get<Media[]>(this.targetUrl(target));
  }

  /** 201; 422 beyond 50 media. */
  add(target: MediaTarget, request: MediaRequest): Observable<Media> {
    return this.http.post<Media>(this.targetUrl(target), request);
  }

  update(id: number, request: MediaRequest): Observable<Media> {
    return this.http.put<Media>(`${this.apiUrl}/media/${id}`, request);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/media/${id}`);
  }

  private targetUrl(target: MediaTarget): string {
    return `${this.apiUrl}/${target.kind === 'destination' ? 'destinations' : 'listings'}/${target.id}/media`;
  }
}
