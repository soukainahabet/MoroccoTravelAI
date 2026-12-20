import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, first, map, Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { RatingSummary, Review } from '../../../core/api/review';
import { ReviewRequest } from '../../../core/api/review-request';
import { matchesTarget, targetBody, TargetRef } from '../../../core/api/target';
import { toHttpParams } from '../../../core/http/http-params';

/** Pages read to find the user's own review of a target (100 per page). */
const SCAN_PAGE_SIZE = 100;
const SCAN_MAX_PAGES = 20;

/**
 * Reviews: public reads (`GET /api/reviews`, `GET /api/reviews/summary`) by destination or by listing, and the
 * signed-in user's own reviews (create, edit, delete, `GET /api/users/me/reviews`).
 */
@Injectable({ providedIn: 'root' })
export class ReviewService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/reviews`;

  destinationSummary(destinationId: number): Observable<RatingSummary> {
    return this.http.get<RatingSummary>(`${this.baseUrl}/summary`, { params: toHttpParams({ destinationId }) });
  }

  /** Visible reviews of a destination; sortable on id, rating, createdAt, updatedAt (default: newest first). */
  destinationReviews(destinationId: number, page: PageRequest): Observable<PageResponse<Review>> {
    return this.http.get<PageResponse<Review>>(this.baseUrl, { params: toHttpParams({ destinationId, ...page }) });
  }

  listingSummary(listingId: number): Observable<RatingSummary> {
    return this.http.get<RatingSummary>(`${this.baseUrl}/summary`, { params: toHttpParams({ listingId }) });
  }

  /** Visible reviews of a catalog listing (accommodation, restaurant, activity or event). */
  listingReviews(listingId: number, page: PageRequest): Observable<PageResponse<Review>> {
    return this.http.get<PageResponse<Review>>(this.baseUrl, { params: toHttpParams({ listingId, ...page }) });
  }

  /** 201; 409 when the user already reviewed this target. Rating 1 to 5, comment 2000 characters at most. */
  create(target: TargetRef, review: ReviewRequest): Observable<Review> {
    return this.http.post<Review>(this.baseUrl, { ...targetBody(target), ...review });
  }

  /** Author only (404 otherwise); a review hidden by moderation stays hidden. */
  update(id: number, review: ReviewRequest): Observable<Review> {
    return this.http.put<Review>(`${this.baseUrl}/${id}`, review);
  }

  /** Author only; 422 for a review hidden by moderation. */
  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  /** The user's reviews, hidden ones included. */
  mine(page: PageRequest): Observable<PageResponse<Review>> {
    return this.http.get<PageResponse<Review>>(`${environment.apiBaseUrl}/users/me/reviews`, {
      params: toHttpParams({ ...page }),
    });
  }

  /** The user's review of a destination or listing (hidden or not), or null; read page by page. */
  findMine(target: TargetRef): Observable<Review | null> {
    const read = (page: number) => this.mine({ page, size: SCAN_PAGE_SIZE, sort: 'id,desc' });
    const match = (review: Review) => matchesTarget(review.target, target);
    return read(0).pipe(
      expand((p) => (p.content.some(match) || p.last || p.number + 1 >= SCAN_MAX_PAGES ? EMPTY : read(p.number + 1))),
      map((p) => p.content.find(match) ?? null),
      first((found): found is Review => found !== null, null),
    );
  }
}
