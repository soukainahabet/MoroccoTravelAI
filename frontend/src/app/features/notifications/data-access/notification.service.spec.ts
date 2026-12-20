import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { notification } from '../../reservations/reservation.testing';
import { NotificationService } from './notification.service';

describe('NotificationService', () => {
  let service: NotificationService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/users/me/notifications`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(NotificationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists all or only the unread notifications', () => {
    service.list(false, { page: 0, size: 20 }).subscribe();
    service.list(true, { page: 1, size: 20, sort: 'createdAt,desc' }).subscribe();

    const [all, unread] = http.match((r) => r.url === base);
    expect(all.request.params.toString()).toBe('page=0&size=20');
    expect(unread.request.params.toString()).toBe('unreadOnly=true&page=1&size=20&sort=createdAt,desc');
    all.flush({});
    unread.flush({});
  });

  it('reads the unread count and keeps it for the header badge', () => {
    let count: number | undefined;
    expect(service.unread()).toBeNull();

    service.unreadCount().subscribe((value) => (count = value));
    http.expectOne(`${base}/unread-count`).flush({ unread: 3 });

    expect(count).toBe(3);
    expect(service.unread()).toBe(3);
  });

  it('marks one notification, then all, as read', () => {
    service.unreadCount().subscribe();
    http.expectOne(`${base}/unread-count`).flush({ unread: 2 });

    service.markAsRead(7).subscribe();
    http.expectOne({ method: 'POST', url: `${base}/7/read` }).flush(notification(7, { read: true }));
    expect(service.unread()).toBe(1);

    service.markAsRead(8, false).subscribe();
    http.expectOne({ method: 'POST', url: `${base}/8/read` }).flush(notification(8, { read: true }));
    expect(service.unread()).toBe(1);

    let after: number | undefined;
    service.markAllAsRead().subscribe((value) => (after = value));
    http.expectOne({ method: 'POST', url: `${base}/read-all` }).flush({ unread: 0 });
    expect(after).toBe(0);
    expect(service.unread()).toBe(0);

    service.resetUnread();
    expect(service.unread()).toBeNull();
  });
});
