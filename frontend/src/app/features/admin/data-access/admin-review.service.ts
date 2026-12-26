import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { ReviewStatus } from '../../../core/api/admin';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { Review, ReviewSentiment } from '../../../core/api/review';
import { toHttpParams } from '../../../core/http/http-params';

/** Result of `POST /api/admin/reviews/sentiment/backfill` (`SentimentBackfillResponse` record). */
export interface SentimentBackfill {
  processed: number;
  analyzed: number;
  remaining: number;
  model: string;
  message: string;
}

/** Reviews moderation (`/api/admin/reviews`). Hiding a review notifies its author. */
@Injectable({ providedIn: 'root' })
export class AdminReviewService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/admin/reviews`;

  /** Every review, or those of a status and/or an AI sentiment; sort: id, rating, createdAt, updatedAt. */
  list(status: ReviewStatus | undefined, page: PageRequest, sentiment?: ReviewSentiment): Observable<PageResponse<Review>> {
    return this.http.get<PageResponse<Review>>(this.baseUrl, { params: toHttpParams({ status, sentiment, ...page }) });
  }

  /**
   * Analyses the sentiment of at most `limit` (1 to 50) commented reviews not analysed yet, oldest first.
   * 503 when the AI is not configured or unavailable; 422 while another run is in progress.
   */
  backfillSentiment(limit: number): Observable<SentimentBackfill> {
    return this.http.post<SentimentBackfill>(`${this.baseUrl}/sentiment/backfill`, null, { params: toHttpParams({ limit }) });
  }

  updateStatus(id: number, status: ReviewStatus): Observable<Review> {
    return this.http.put<Review>(`${this.baseUrl}/${id}/status`, { status });
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
