import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { AdminReservation, ReservationStatus } from '../../../core/api/admin';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { toHttpParams } from '../../../core/http/http-params';

/** Reservation requests handling (`/api/admin/reservations`). The requester is notified of each decision. */
@Injectable({ providedIn: 'root' })
export class AdminReservationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/admin/reservations`;

  /** Sort: id, status, startDate, createdAt, updatedAt (default: createdAt desc). */
  list(query: { status?: ReservationStatus; listingId?: number }, page: PageRequest): Observable<PageResponse<AdminReservation>> {
    return this.http.get<PageResponse<AdminReservation>>(this.baseUrl, { params: toHttpParams({ ...query, ...page }) });
  }

  get(id: number): Observable<AdminReservation> {
    return this.http.get<AdminReservation>(`${this.baseUrl}/${id}`);
  }

  /** Only a PENDING request (422 otherwise). The optional note is sent to the requester. */
  confirm(id: number, adminNote: string | null): Observable<AdminReservation> {
    return this.http.post<AdminReservation>(`${this.baseUrl}/${id}/confirm`, { adminNote });
  }

  reject(id: number, adminNote: string | null): Observable<AdminReservation> {
    return this.http.post<AdminReservation>(`${this.baseUrl}/${id}/reject`, { adminNote });
  }
}
