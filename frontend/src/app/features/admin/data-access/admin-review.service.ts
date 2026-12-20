import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { ReviewStatus } from '../../../core/api/admin';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { Review } from '../../../core/api/review';
import { toHttpParams } from '../../../core/http/http-params';

/** Reviews moderation (`/api/admin/reviews`). Hiding a review notifies its author. */
@Injectable({ providedIn: 'root' })
export class AdminReviewService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/admin/reviews`;

  /** Every review, or those of a status; sort: id, rating, createdAt, updatedAt. */
  list(status: ReviewStatus | undefined, page: PageRequest): Observable<PageResponse<Review>> {
    return this.http.get<PageResponse<Review>>(this.baseUrl, { params: toHttpParams({ status, ...page }) });
  }

  updateStatus(id: number, status: ReviewStatus): Observable<Review> {
    return this.http.put<Review>(`${this.baseUrl}/${id}/status`, { status });
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
