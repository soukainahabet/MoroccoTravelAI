import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../environments/environment';
import { page } from '../../catalog/accommodations/accommodation.testing';
import { dom, flush, reservation } from '../shared/admin.testing';
import AdminDashboard from './admin-dashboard';

const API = environment.apiBaseUrl;

describe('AdminDashboard', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  const { el, text, stable, button } = dom(() => harness);
  const stat = (name: string) => el().querySelector(`[data-stat="${name}"]`)?.textContent?.trim();

  /** Answers every pending count request with `total(path, status)`. */
  const answer = (total: (path: string, status: string | null) => number | 'error') => {
    for (const req of http.match(() => true)) {
      const path = req.request.url.replace(API, '');
      const status = req.request.params.get('status');
      const value = total(path, status);
      if (value === 'error') {
        flush(req, null, { status: 503, statusText: 'Unavailable' });
      } else if (path === '/admin/reservations' && status === 'PENDING') {
        flush(req, page(value > 0 ? [reservation(31)] : [], 0, value, 5));
      } else {
        flush(req, page([], 0, value, 1));
      }
    }
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'admin', component: AdminDashboard }], withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  it('shows the figures with the pending requests highlighted and linked', async () => {
    await harness.navigateByUrl('/admin');
    expect(el().querySelector('[aria-busy="true"]')).not.toBeNull();
    answer((path, status) => {
      if (path === '/destinations') return 1250;
      if (path === '/admin/reservations') return status === 'PENDING' ? 3 : 1;
      if (path === '/admin/users') return 40;
      return 5;
    });
    await stable();

    expect(stat('destinations')).toBe('1 250');
    expect(stat('reservations-PENDING')).toBe('3');
    expect(stat('listings-EVENT')).toBe('5');
    expect(stat('users')).toBe('40');
    expect(text()).toContain('Riad Yasmine');
    expect(el().querySelector('a[href="/admin/reservations?status=PENDING"]')?.textContent).toContain('Traiter les demandes');
    expect(el().querySelector('a[href="/admin/reservations/31"]')).not.toBeNull();
    expect(el().querySelector('a[href="/admin/catalog?type=RESTAURANT"]')).not.toBeNull();
    expect(el().querySelector('[role="alert"]')).toBeNull();
  });

  it('keeps the available figures when some requests fail, and retries', async () => {
    await harness.navigateByUrl('/admin');
    answer((path) => (path === '/admin/users' || path === '/admin/reviews' ? 'error' : 0));
    await stable();
    expect(stat('users')).toBe('—');
    expect(stat('reviews-HIDDEN')).toBe('—');
    expect(stat('destinations')).toBe('0');
    expect(text()).toContain('Aucune demande à traiter');
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('Certains chiffres n’ont pas pu être chargés');

    button('Réessayer').click();
    await stable();
    answer(() => 2);
    await stable();
    expect(stat('users')).toBe('2');
    expect(el().querySelector('[role="alert"]')).toBeNull();
  });
});
