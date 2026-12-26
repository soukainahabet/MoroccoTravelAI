import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { AppNotification, UnreadCount } from '../../../core/api/notification';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { toHttpParams } from '../../../core/http/http-params';

/**
 * Notifications of the signed-in user (`/api/users/me/notifications`, authenticated).
 * `unread` keeps the last known number of unread notifications for a header badge: it is refreshed by
 * `unreadCount()` and kept in step by the mark-as-read calls (null until first read).
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/users/me/notifications`;
  private readonly unreadState = signal<number | null>(null);

  /** Last known unread count; null before the first `unreadCount()` (or after `resetUnread()`). */
  readonly unread = this.unreadState.asReadonly();

  /** Newest first; `unreadOnly` keeps the unread ones. Sortable on id and createdAt. */
  list(unreadOnly: boolean, page: PageRequest): Observable<PageResponse<AppNotification>> {
    return this.http.get<PageResponse<AppNotification>>(this.baseUrl, {
      params: toHttpParams({ unreadOnly: unreadOnly || null, ...page }),
    });
  }

  /** `GET …/unread-count`; also updates `unread`. */
  unreadCount(): Observable<number> {
    return this.http.get<UnreadCount>(`${this.baseUrl}/unread-count`).pipe(
      map((response) => response.unread),
      tap((count) => this.unreadState.set(count)),
    );
  }

  /** Idempotent on the server. `wasUnread`: whether to decrement the known unread count. */
  markAsRead(id: number, wasUnread = true): Observable<AppNotification> {
    return this.http.post<AppNotification>(`${this.baseUrl}/${id}/read`, null).pipe(
      tap(() => {
        if (wasUnread) {
          this.unreadState.update((count) => (count === null ? null : Math.max(0, count - 1)));
        }
      }),
    );
  }

  /** Marks every notification as read; returns the new unread count (0). */
  markAllAsRead(): Observable<number> {
    return this.http.post<UnreadCount>(`${this.baseUrl}/read-all`, null).pipe(
      map((response) => response.unread),
      tap((count) => this.unreadState.set(count)),
    );
  }

  /** Forgets the known count (e.g. on sign-out). */
  resetUnread(): void {
    this.unreadState.set(null);
  }
}
