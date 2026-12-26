import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../environments/environment';
import { routes } from './app.routes';
import { Shell } from './layout/shell/shell';

describe('App routes', () => {
  beforeEach(() => {
    // Same router features as app.config.ts. Feature pages may call the API (e.g. /destinations):
    // requests stay pending in the testing backend.
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding()), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('renders the shell at the root', async () => {
    const harness = await RouterTestingHarness.create('/');

    expect(harness.fixture.debugElement.query((el) => el.componentInstance instanceof Shell)).toBeTruthy();
  });

  it.each(['destinations', 'catalog', 'map'])('lazy-loads the %s feature', async (path) => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/${path}`);

    expect(TestBed.inject(Router).url).toBe(`/${path}`);
  });

  it('opens the login page from /auth and protects the personal pages', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/auth');
    expect(TestBed.inject(Router).url).toBe('/auth/login');

    for (const path of ['/account', '/itineraries', '/itineraries/new', '/itineraries/3', '/planner/new', '/assistant',
      '/favorites', '/reservations', '/notifications', '/admin', '/admin/users']) {
      await harness.navigateByUrl(path);
      expect(TestBed.inject(Router).url).toBe(`/auth/login?returnUrl=${encodeURIComponent(path)}&reason=required`);
    }
  });

  it('serves the destination detail page, which loads the destination from its id', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/destinations/42');
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/destinations/42');
    TestBed.inject(HttpTestingController).expectOne(`${environment.apiBaseUrl}/destinations/42`);
  });

  it.each([
    ['/catalog/accommodations', `${environment.apiBaseUrl}/accommodations`],
    ['/catalog/accommodations/5', `${environment.apiBaseUrl}/accommodations/5`],
    ['/catalog/restaurants', `${environment.apiBaseUrl}/restaurants`],
    ['/catalog/restaurants/5', `${environment.apiBaseUrl}/restaurants/5`],
    ['/catalog/activities', `${environment.apiBaseUrl}/activities`],
    ['/catalog/activities/5', `${environment.apiBaseUrl}/activities/5`],
    ['/catalog/events', `${environment.apiBaseUrl}/events`],
    ['/catalog/events/5', `${environment.apiBaseUrl}/events/5`],
  ])('serves %s from the catalog feature', async (url, apiUrl) => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe(url);
    TestBed.inject(HttpTestingController).expectOne((r) => r.url === apiUrl);
  });

  it('redirects unknown URLs to the root', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/unknown/page');

    expect(TestBed.inject(Router).url).toBe('/');
  });
});
