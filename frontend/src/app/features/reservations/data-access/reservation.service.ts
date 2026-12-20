import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { Reservation, ReservationRequest, ReservationStatus } from '../../../core/api/reservation';
import { toHttpParams } from '../../../core/http/http-params';

/** Reservation requests of the signed-in user (`/api/reservations`, authenticated, no payment). */
@Injectable({ providedIn: 'root' })
export class ReservationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/reservations`;

  /** 201 with the created request (PENDING); 400 invalid dates, 409 same listing and date, 422 too many pending. */
  create(request: ReservationRequest): Observable<Reservation> {
    return this.http.post<Reservation>(this.baseUrl, request);
  }

  /** The user's requests, optionally by status; sortable on id, status, startDate, createdAt, updatedAt. */
  list(status: ReservationStatus | null, page: PageRequest): Observable<PageResponse<Reservation>> {
    return this.http.get<PageResponse<Reservation>>(this.baseUrl, { params: toHttpParams({ status, ...page }) });
  }

  /** 404 for a request of another user. */
  get(id: number): Observable<Reservation> {
    return this.http.get<Reservation>(`${this.baseUrl}/${id}`);
  }

  /** PENDING or CONFIRMED request not started yet; 422 otherwise. */
  cancel(id: number): Observable<Reservation> {
    return this.http.post<Reservation>(`${this.baseUrl}/${id}/cancel`, null);
  }
}
