import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { authResponse } from '../../core/auth/auth.testing';
import { page } from '../catalog/accommodations/accommodation.testing';
import { notification } from '../reservations/reservation.testing';
import { NotificationService } from './data-access/notification.service';
import NotificationList from './notification-list/notification-list';

const API = environment.apiBaseUrl;
const BASE = `${API}/users/me/notifications`;

const flush = (req: TestRequest, body: unknown) => req.flush(body as Parameters<TestRequest['flush']>[0]);

describe('NotificationList', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const el = () => harness.routeNativeElement!;
  const text = () => el().textContent!.replace(/\s+/g, ' ');
  const stable = () => harness.fixture.whenStable();
  const button = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim().startsWith(label))!;
  const respond = (list: unknown, unread: number) => {
    flush(http.expectOne((r) => r.url === BASE), list);
    http.expectOne(`${BASE}/unread-count`).flush({ unread });
  };

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'notifications', component: NotificationList }], withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const done = firstValueFrom(TestBed.inject(AuthService).login({ email: 'a', password: 'b' }));
    http.expectOne(`${API}/auth/login`).flush(authResponse());
    await done;
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('shows unread and read notifications, marks one as read and updates the badge', async () => {
    await harness.navigateByUrl('/notifications');
    respond(
      page([
        notification(1),
        notification(2, { type: 'REVIEW_HIDDEN', title: 'Avis masqué', message: 'Votre avis a été masqué.', reservationId: null, read: true }),
      ]),
      1,
    );
    await stable();

    expect(text()).toContain('Réservation confirmée');
    expect(el().querySelector('li')?.textContent).toContain('Non lue');
    expect(el().querySelectorAll('a[href="/reservations/40"]').length).toBe(1);
    expect(TestBed.inject(NotificationService).unread()).toBe(1);

    el().querySelector<HTMLButtonElement>('button[aria-label="Marquer « Réservation confirmée » comme lue"]')!.click();
    flush(http.expectOne({ method: 'POST', url: `${BASE}/1/read` }), notification(1, { read: true }));
    await stable();

    expect(el().querySelector('li')?.textContent).not.toContain('Non lue');
    expect(TestBed.inject(NotificationService).unread()).toBe(0);
    expect(button('Tout marquer comme lu').disabled).toBe(true);
  });

  it('filters the unread notifications and marks them all as read', async () => {
    await harness.navigateByUrl('/notifications?filter=unread');
    const list = http.expectOne((r) => r.url === BASE);
    expect(list.request.params.get('unreadOnly')).toBe('true');
    flush(list, page([notification(1), notification(3, { type: 'RESERVATION_REJECTED', title: 'Réservation refusée', reservationId: 41 })]));
    http.expectOne(`${BASE}/unread-count`).flush({ unread: 2 });
    await stable();
    expect(el().querySelector('.chip[aria-pressed="true"]')?.textContent).toContain('Non lues');
    expect(el().querySelector('.chip[aria-pressed="true"]')?.textContent).toContain('2');

    button('Tout marquer comme lu').click();
    http.expectOne({ method: 'POST', url: `${BASE}/read-all` }).flush({ unread: 0 });
    await stable();
    respond(page([]), 0);
    await stable();

    expect(text()).toContain('Toutes vos notifications sont marquées comme lues.');
    expect(text()).toContain('Aucune notification non lue');
    button('Voir toutes les notifications').click();
    await stable();
    expect(TestBed.inject(Router).url).toBe('/notifications');
    flush(http.expectOne((r) => r.url === BASE), page([]));
    await stable();
    expect(text()).toContain('Aucune notification');
  });

  it('shows the error state with retry', async () => {
    await harness.navigateByUrl('/notifications');
    http.expectOne((r) => r.url === BASE).flush(null, { status: 503, statusText: 'Unavailable' });
    http.expectOne(`${BASE}/unread-count`).flush(null, { status: 503, statusText: 'Unavailable' });
    await stable();
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger vos notifications');

    button('Réessayer').click();
    await stable();
    respond(page([notification(1)]), 1);
    await stable();
    expect(text()).toContain('Réservation confirmée');
  });
});
