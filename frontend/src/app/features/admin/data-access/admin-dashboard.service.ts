import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';

import { environment } from '../../../../environments/environment';
import {
  AdminReservation,
  LISTING_TYPES,
  ListingType,
  RESERVATION_STATUSES,
  ReservationStatus,
  ReviewStatus,
} from '../../../core/api/admin';
import { PageResponse } from '../../../core/api/page';
import { toHttpParams } from '../../../core/http/http-params';

/** A count, null when its request failed. */
export type Count = number | null;

export interface DashboardStats {
  destinations: Count;
  listings: Record<ListingType, Count>;
  inactiveListings: Count;
  users: Count;
  reviews: Record<ReviewStatus, Count>;
  reservations: Record<ReservationStatus, Count>;
  /** The most recent pending requests (5 at most). */
  latestPending: AdminReservation[];
  /** Number of failed requests (the other figures are still shown). */
  failures: number;
}

const LATEST_PENDING = 5;

/**
 * Dashboard figures, computed from the existing list endpoints (`totalElements` of small pages): no dedicated
 * statistics endpoint. Each figure fails independently.
 */
@Injectable({ providedIn: 'root' })
export class AdminDashboardService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiBaseUrl;

  stats(): Observable<DashboardStats> {
    const listingCounts = LISTING_TYPES.map((type) => this.count('admin/listings', { type }));
    const reservationCounts = RESERVATION_STATUSES.filter((s) => s !== 'PENDING').map((status) =>
      this.count('admin/reservations', { status }),
    );
    const pending = this.http
      .get<PageResponse<AdminReservation>>(`${this.apiUrl}/admin/reservations`, {
        params: toHttpParams({ status: 'PENDING', page: 0, size: LATEST_PENDING, sort: 'createdAt,desc' }),
      })
      .pipe(catchError(() => of(null)));

    return forkJoin({
      destinations: this.count('destinations', {}),
      listings: forkJoin(listingCounts),
      inactiveListings: this.count('admin/listings', { status: 'INACTIVE' }),
      users: this.count('admin/users', {}),
      visibleReviews: this.count('admin/reviews', { status: 'VISIBLE' }),
      hiddenReviews: this.count('admin/reviews', { status: 'HIDDEN' }),
      reservations: forkJoin(reservationCounts),
      pending,
    }).pipe(
      map((r) => {
        const [confirmed, rejected, cancelled] = r.reservations;
        const stats: DashboardStats = {
          destinations: r.destinations,
          listings: {
            ACCOMMODATION: r.listings[0],
            RESTAURANT: r.listings[1],
            ACTIVITY: r.listings[2],
            EVENT: r.listings[3],
          },
          inactiveListings: r.inactiveListings,
          users: r.users,
          reviews: { VISIBLE: r.visibleReviews, HIDDEN: r.hiddenReviews },
          reservations: {
            PENDING: r.pending?.totalElements ?? null,
            CONFIRMED: confirmed,
            REJECTED: rejected,
            CANCELLED: cancelled,
          },
          latestPending: r.pending?.content ?? [],
          failures: 0,
        };
        const all = [
          stats.destinations,
          ...Object.values(stats.listings),
          stats.inactiveListings,
          stats.users,
          ...Object.values(stats.reviews),
          ...Object.values(stats.reservations),
        ];
        stats.failures = all.filter((value) => value === null).length;
        return stats;
      }),
    );
  }

  /** `totalElements` of a one-element page, null when the request fails. */
  private count(path: string, query: Record<string, string>): Observable<Count> {
    return this.http
      .get<PageResponse<unknown>>(`${this.apiUrl}/${path}`, { params: toHttpParams({ ...query, page: 0, size: 1 }) })
      .pipe(
        map((page) => page.totalElements),
        catchError(() => of(null)),
      );
  }
}
