import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, first, map, Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { Favorite } from '../../../core/api/favorite';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { matchesTarget, targetBody, TargetRef } from '../../../core/api/target';
import { toHttpParams } from '../../../core/http/http-params';

/** Pages read to find a favourite: the backend allows 500 favourites per user, 100 per page. */
const SCAN_PAGE_SIZE = 100;
const SCAN_MAX_PAGES = 5;

/** Favourites of the signed-in user (`/api/users/me/favorites`, authenticated). */
@Injectable({ providedIn: 'root' })
export class FavoriteService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/users/me/favorites`;

  /** Sortable on id and createdAt (default: newest first). */
  list(page: PageRequest): Observable<PageResponse<Favorite>> {
    return this.http.get<PageResponse<Favorite>>(this.baseUrl, { params: toHttpParams({ ...page }) });
  }

  /** 201; 409 when the element is already a favourite, 422 when the maximum is reached. */
  add(target: TargetRef): Observable<Favorite> {
    return this.http.post<Favorite>(this.baseUrl, targetBody(target));
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  /**
   * The favourite of a destination or listing, or null. There is no lookup endpoint: the user's favourites are
   * read page by page until it is found.
   */
  findFor(target: TargetRef): Observable<Favorite | null> {
    const read = (page: number) => this.list({ page, size: SCAN_PAGE_SIZE, sort: 'id,desc' });
    const match = (favorite: Favorite) => matchesTarget(favorite.target, target);
    return read(0).pipe(
      expand((p) => (p.content.some(match) || p.last || p.number + 1 >= SCAN_MAX_PAGES ? EMPTY : read(p.number + 1))),
      map((p) => p.content.find(match) ?? null),
      first((found): found is Favorite => found !== null, null),
    );
  }
}
