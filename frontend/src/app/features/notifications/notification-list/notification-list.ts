import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, of, switchMap, tap } from 'rxjs';

import { AppNotification, NotificationType } from '../../../core/api/notification';
import { PageResponse } from '../../../core/api/page';
import { errorMessage } from '../../../core/http/api-error';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { NotificationService } from '../data-access/notification.service';

export const PAGE_SIZE = 20;

const TYPE_LABELS: Readonly<Record<NotificationType, string>> = {
  RESERVATION_CONFIRMED: 'Réservation',
  RESERVATION_REJECTED: 'Réservation',
  REVIEW_HIDDEN: 'Avis',
};

const DATE_TIME = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** `/notifications`: the user's notifications, newest first, all or unread only (`?filter=unread`), paged by `?page=`. */
@Component({
  selector: 'mt-notification-list',
  imports: [RouterLink, Pagination],
  templateUrl: './notification-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class NotificationList {
  /** `?filter=unread` and `?page=` (1-based), bound by the router. */
  readonly filter = input<string>();
  readonly page = input<string>();

  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly reload = signal(0);

  protected readonly unreadOnly = computed(() => this.filter() === 'unread');
  protected readonly pageIndex = computed(() => {
    const raw = this.page();
    return raw && /^[1-9]\d{0,5}$/.test(raw) ? Number(raw) - 1 : 0;
  });

  /** Marked as read on this page since the last load. */
  protected readonly readIds = signal<ReadonlySet<number>>(new Set());

  /** Filter and page together: changing both makes a single request. */
  private readonly query = computed(() => ({ unreadOnly: this.unreadOnly(), page: this.pageIndex() }));

  protected readonly state = toSignal(
    combineLatest([toObservable(this.query), toObservable(this.reload)]).pipe(
      tap(() => this.readIds.set(new Set())),
      switchMap(([{ unreadOnly, page }]) =>
        toLoadState(this.notifications.list(unreadOnly, { page, size: PAGE_SIZE, sort: 'createdAt,desc' })),
      ),
    ),
    { initialValue: LOADING as LoadState<PageResponse<AppNotification>> },
  );

  /** Unread count, refreshed with the list (also feeds the header badge through the service). */
  protected readonly unread = toSignal(
    toObservable(this.reload).pipe(switchMap(() => this.notifications.unreadCount().pipe(catchError(() => of(null))))),
    { initialValue: null },
  );
  protected readonly knownUnread = computed(() => this.notifications.unread() ?? this.unread());

  protected readonly marking = signal<number | 'all' | null>(null);
  protected readonly notice = signal<{ tone: 'success' | 'error'; text: string } | null>(null);

  protected readonly typeLabels = TYPE_LABELS;

  constructor() {
    effect(() => {
      const s = this.state();
      if (s.status === 'success' && s.value.content.length === 0 && s.value.number > 0 && s.value.totalPages > 0) {
        const last = s.value.totalPages;
        void this.router.navigate([], { queryParams: { page: last > 1 ? last : null }, queryParamsHandling: 'merge', replaceUrl: true });
      }
    });
  }

  protected isRead(notification: AppNotification): boolean {
    return notification.read || this.readIds().has(notification.id);
  }

  protected formatDate(iso: string): string {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? '' : DATE_TIME.format(date);
  }

  protected show(unreadOnly: boolean): void {
    this.notice.set(null);
    void this.router.navigate([], { queryParams: { filter: unreadOnly ? 'unread' : null, page: null }, queryParamsHandling: 'merge' });
  }

  protected markAsRead(notification: AppNotification): void {
    if (this.isRead(notification)) return;
    this.marking.set(notification.id);
    this.notice.set(null);
    this.notifications.markAsRead(notification.id).subscribe({
      next: () => {
        this.marking.set(null);
        this.readIds.update((ids) => new Set([...ids, notification.id]));
      },
      error: (error: unknown) => {
        this.marking.set(null);
        this.notice.set({ tone: 'error', text: errorMessage(error) });
      },
    });
  }

  /** Following the link of an unread notification also marks it as read. */
  protected open(notification: AppNotification): void {
    if (!this.isRead(notification)) {
      this.notifications.markAsRead(notification.id).subscribe({ error: () => undefined });
    }
  }

  protected markAllAsRead(): void {
    this.marking.set('all');
    this.notice.set(null);
    this.notifications.markAllAsRead().subscribe({
      next: () => {
        this.marking.set(null);
        this.notice.set({ tone: 'success', text: 'Toutes vos notifications sont marquées comme lues.' });
        this.reload.update((n) => n + 1);
      },
      error: (error: unknown) => {
        this.marking.set(null);
        this.notice.set({ tone: 'error', text: errorMessage(error) });
      },
    });
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
