import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { forkJoin, map, Observable, of, switchMap } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { DestinationRequest } from '../../../core/api/admin';
import { Destination } from '../../../core/api/destination';
import { DestinationCategory } from '../../../core/api/destination-category';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { toHttpParams } from '../../../core/http/http-params';

/** Up to 20 pages of 100 destinations are read for the destination pickers. */
const OPTIONS_PAGE_SIZE = 100;
const OPTIONS_MAX_PAGES = 20;

/** Destinations administration: public reads, ADMIN writes (`/api/destinations`). */
@Injectable({ providedIn: 'root' })
export class AdminDestinationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/destinations`;

  /** `GET /api/destinations`, or `/search` with a partial name and/or a category. */
  list(query: { name?: string; category?: DestinationCategory }, page: PageRequest): Observable<PageResponse<Destination>> {
    const name = query.name?.trim() || undefined;
    const url = name || query.category ? `${this.baseUrl}/search` : this.baseUrl;
    return this.http.get<PageResponse<Destination>>(url, { params: toHttpParams({ name, category: query.category, ...page }) });
  }

  get(id: number): Observable<Destination> {
    return this.http.get<Destination>(`${this.baseUrl}/${id}`);
  }

  /** 201; 409 when the name is already taken. */
  create(request: DestinationRequest): Observable<Destination> {
    return this.http.post<Destination>(this.baseUrl, request);
  }

  update(id: number, request: DestinationRequest): Observable<Destination> {
    return this.http.put<Destination>(`${this.baseUrl}/${id}`, request);
  }

  /** 204; refused (409) while listings still belong to the destination. */
  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  /** Every destination sorted by name, for the select boxes (filters, listing form). */
  options(): Observable<Destination[]> {
    const pageOf = (page: number) =>
      this.http.get<PageResponse<Destination>>(this.baseUrl, {
        params: toHttpParams({ page, size: OPTIONS_PAGE_SIZE, sort: 'name,asc' }),
      });
    return pageOf(0).pipe(
      switchMap((first) => {
        const pages = Math.min(first.totalPages, OPTIONS_MAX_PAGES);
        if (pages <= 1) {
          return of(first.content);
        }
        const rest = Array.from({ length: pages - 1 }, (_, i) => pageOf(i + 1));
        return forkJoin(rest).pipe(map((others) => [first, ...others].flatMap((p) => p.content)));
      }),
    );
  }
}
