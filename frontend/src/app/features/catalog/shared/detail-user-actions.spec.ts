import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/auth/auth.service';
import { authResponse } from '../../../core/auth/auth.testing';
import { review, targetSummary } from '../../reservations/reservation.testing';
import { accommodation, page } from '../accommodations/accommodation.testing';
import AccommodationDetail from '../accommodations/accommodation-detail/accommodation-detail';
import ActivityDetail from '../activities/activity-detail/activity-detail';
import RestaurantDetail from '../restaurants/restaurant-detail/restaurant-detail';
import { activity, restaurant } from './catalog.testing';

const API = environment.apiBaseUrl;

/** Reserve, favourite and review entry points of the listing pages. */
describe('Listing pages: user actions', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const el = () => harness.routeNativeElement!;
  const text = () => el().textContent!.replace(/\s+/g, ' ');
  const stable = () => harness.fixture.whenStable();
  const get = (url: string): TestRequest => http.expectOne((r) => r.method === 'GET' && r.url === url);
  const flush = (req: TestRequest, body: unknown) => req.flush(body as Parameters<TestRequest['flush']>[0]);

  /** Opens a listing page and answers its own requests (listing, media, rating, latest reviews). */
  const open = async (url: string, api: string, item: unknown, id: number) => {
    void harness.navigateByUrl(url);
    await stable();
    flush(get(api), item);
    await stable();
    flush(get(`${API}/listings/${id}/media`), []);
    flush(get(`${API}/reviews/summary`), { reviewCount: 0, averageRating: null });
    flush(get(`${API}/reviews`), page([]));
    await stable();
  };

  const signIn = async () => {
    const done = firstValueFrom(TestBed.inject(AuthService).login({ email: 'a', password: 'b' }));
    http.expectOne(`${API}/auth/login`).flush(authResponse());
    await done;
  };

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'catalog/accommodations/:id', component: AccommodationDetail },
            { path: 'catalog/activities/:id', component: ActivityDetail },
            { path: 'catalog/restaurants/:id', component: RestaurantDetail },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('invites a visitor to sign in to reserve an activity or review it, without favourite button', async () => {
    await open('/catalog/activities/9', `${API}/activities/9`, activity(9), 9);

    const reserve = el().querySelector<HTMLAnchorElement>('aside a[href^="/auth/login"]')!;
    expect(reserve.textContent).toContain('Se connecter pour réserver');
    expect(reserve.getAttribute('href')).toContain('returnUrl=%2Fcatalog%2Factivities%2F9');
    expect(text()).toContain('Se connecter pour donner son avis');
    expect(text()).not.toContain('Ajouter aux favoris');
  });

  it('offers no reservation for a restaurant', async () => {
    await open('/catalog/restaurants/6', `${API}/restaurants/6`, restaurant(6), 6);

    expect(text()).not.toContain('Demande de réservation');
    expect(text()).toContain('Mon avis');
  });

  it('gives a signed-in user the reservation form, the favourite toggle, and refreshes the reviews after theirs', async () => {
    await signIn();
    await open('/catalog/accommodations/21', `${API}/accommodations/21`, accommodation(21, { name: 'Riad Mogador' }), 21);
    flush(get(`${API}/users/me/favorites`), page([], 0, 0, 100));
    flush(get(`${API}/users/me/reviews`), page([], 0, 0, 100));
    await stable();

    expect(el().querySelector('#reservation-start')).toBeTruthy();
    expect(el().querySelector('#reservation-end')).toBeTruthy();
    expect(el().querySelector('aside button[aria-label="Ajouter « Riad Mogador » aux favoris"]')).toBeTruthy();

    [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Donner mon avis'))!.click();
    await stable();
    el().querySelectorAll<HTMLInputElement>('input[name="rating"]')[3].click();
    await stable();
    [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Publier mon avis'))!.click();
    const post = http.expectOne({ method: 'POST', url: `${API}/reviews` });
    expect(post.request.body).toEqual({ listingId: 21, rating: 4, comment: null });
    flush(post, review(3, targetSummary('ACCOMMODATION', 21), { rating: 4, comment: null }));
    await stable();

    // The rating and the latest reviews are reloaded.
    flush(get(`${API}/reviews/summary`), { reviewCount: 1, averageRating: 4 });
    flush(get(`${API}/reviews`), page([review(3, targetSummary('ACCOMMODATION', 21), { rating: 4, comment: null, authorName: 'Amal B.' })]));
    await stable();
    expect(text()).toContain('(1 avis)');
    expect(text()).toContain('Amal B.');
  });
});
