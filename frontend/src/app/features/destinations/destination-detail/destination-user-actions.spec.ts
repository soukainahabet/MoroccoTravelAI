import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { Destination } from '../../../core/api/destination';
import { AuthService } from '../../../core/auth/auth.service';
import { authResponse } from '../../../core/auth/auth.testing';
import { page } from '../../catalog/accommodations/accommodation.testing';
import { favorite, targetSummary } from '../../reservations/reservation.testing';
import DestinationDetail from './destination-detail';

const API = environment.apiBaseUrl;

const DESTINATION: Destination = {
  id: 7,
  name: 'Chefchaouen',
  description: 'La perle bleue du Rif.',
  city: 'Chefchaouen',
  region: 'Tanger-Tétouan-Al Hoceïma',
  category: 'MEDINA',
  imageUrl: null,
  latitude: null,
  longitude: null,
  createdAt: '',
  updatedAt: '',
};

/** Favourite and review entry points of the destination page. */
describe('DestinationDetail: user actions', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const el = () => harness.routeNativeElement!;
  const text = () => el().textContent!.replace(/\s+/g, ' ');
  const stable = () => harness.fixture.whenStable();
  const flush = (req: TestRequest, body: unknown) => req.flush(body as Parameters<TestRequest['flush']>[0]);

  /** Opens the page and answers the destination and its secondary blocks (all empty). */
  const open = async () => {
    void harness.navigateByUrl('/destinations/7');
    await stable();
    flush(http.expectOne(`${API}/destinations/7`), DESTINATION);
    await stable();
    for (const req of http.match((r) => !r.url.includes('/users/me/'))) {
      if (req.request.url.endsWith('/media')) flush(req, []);
      else if (req.request.url.endsWith('/weather')) req.flush(null, { status: 503, statusText: 'Unavailable' });
      else if (req.request.url.endsWith('/summary')) flush(req, { reviewCount: 0, averageRating: null });
      else flush(req, page([]));
    }
    await stable();
  };

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'destinations/:id', component: DestinationDetail }], withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('invites a visitor to sign in to review, without favourite button', async () => {
    await open();
    expect(text()).toContain('Se connecter pour donner son avis');
    expect(text()).not.toContain('Ajouter aux favoris');
  });

  it('lets a signed-in user add the destination to their favourites', async () => {
    const done = firstValueFrom(TestBed.inject(AuthService).login({ email: 'a', password: 'b' }));
    http.expectOne(`${API}/auth/login`).flush(authResponse());
    await done;
    await open();
    flush(http.expectOne((r) => r.url === `${API}/users/me/favorites`), page([], 0, 0, 100));
    flush(http.expectOne((r) => r.url === `${API}/users/me/reviews`), page([], 0, 0, 100));
    await stable();

    expect(text()).toContain('Vous n’avez pas encore donné votre avis sur Chefchaouen.');
    el().querySelector<HTMLButtonElement>('aside button[aria-label="Ajouter « Chefchaouen » aux favoris"]')!.click();
    const add = http.expectOne({ method: 'POST', url: `${API}/users/me/favorites` });
    expect(add.request.body).toEqual({ destinationId: 7 });
    flush(add, favorite(5, targetSummary('DESTINATION', 7)));
    await stable();
    expect(el().querySelector('aside button[aria-label="Retirer « Chefchaouen » des favoris"]')).toBeTruthy();
  });
});
