import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { authResponse } from '../../core/auth/auth.testing';
import { page } from '../catalog/accommodations/accommodation.testing';
import { favorite, targetSummary } from '../reservations/reservation.testing';
import { failImage, loadImages } from '../../shared/images/image.testing';
import { resizedImageUrl } from '../../shared/images/image-url';
import { PHOTO_CREDITS } from '../destinations/photo-credits';
import FavoriteList from './favorite-list/favorite-list';
import { FavoriteToggle } from './favorite-toggle/favorite-toggle';

const API = environment.apiBaseUrl;
const BASE = `${API}/users/me/favorites`;

const flush = (req: TestRequest, body: unknown) => req.flush(body as Parameters<TestRequest['flush']>[0]);
const conflict = { status: 409, message: 'Cet élément est déjà dans vos favoris', timestamp: '', error: '', path: '' };

async function signIn(http: HttpTestingController): Promise<void> {
  const done = firstValueFrom(TestBed.inject(AuthService).login({ email: 'a', password: 'b' }));
  http.expectOne(`${API}/auth/login`).flush(authResponse());
  await done;
}

describe('Favorites', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'favorites', component: FavoriteList }], withComponentInputBinding()),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  describe('list', () => {
    let harness: RouterTestingHarness;
    const el = () => harness.routeNativeElement!;
    const text = () => el().textContent!.replace(/\s+/g, ' ');

    beforeEach(async () => {
      await signIn(http);
      harness = await RouterTestingHarness.create();
    });

    it('links each favourite to its page and removes one', async () => {
      await harness.navigateByUrl('/favorites');
      const req = http.expectOne((r) => r.url === BASE);
      expect(req.request.params.toString()).toBe('page=0&size=12&sort=createdAt,desc');
      flush(req, page([
        favorite(1, targetSummary('DESTINATION', 3, { name: 'Chefchaouen', region: 'Tanger-Tétouan-Al Hoceïma' })),
        favorite(2, targetSummary('ACCOMMODATION', 5, { name: 'Riad Yasmine', price: 900, priceUnit: 'PER_NIGHT' })),
      ]));
      await harness.fixture.whenStable();

      expect(el().querySelector('#favorites-count')?.textContent).toContain('2 favoris');
      expect(el().querySelector('h3 a[href="/destinations/3"]')?.textContent).toContain('Chefchaouen');
      expect(el().querySelector('h3 a[href="/catalog/accommodations/5"]')?.textContent).toContain('Riad Yasmine');
      expect(text()).toContain('Hébergement · Marrakech');
      expect(text()).toContain('dès 900 MAD / nuit');

      el().querySelector<HTMLButtonElement>('button[aria-label="Retirer « Riad Yasmine » des favoris"]')!.click();
      http.expectOne({ method: 'DELETE', url: `${BASE}/2` }).flush(null);
      await harness.fixture.whenStable();
      flush(http.expectOne((r) => r.url === BASE), page([favorite(1, targetSummary('DESTINATION', 3, { name: 'Chefchaouen' }))]));
      await harness.fixture.whenStable();
      expect(text()).toContain('« Riad Yasmine » a été retiré de vos favoris.');
      expect(el().querySelector('#favorites-count')?.textContent).toContain('1 favori');
    });

    it('credits a reused destination photo below its image, and no other photo', async () => {
      const credit = PHOTO_CREDITS[1];
      await harness.navigateByUrl('/favorites');
      flush(http.expectOne((r) => r.url === BASE), page([
        favorite(1, targetSummary('DESTINATION', 3, { name: 'Salé', imageUrl: credit.imageUrl })),
        favorite(2, targetSummary('ACCOMMODATION', 5, { name: 'Riad Yasmine', imageUrl: 'https://example.org/riad.jpg' })),
      ]));
      await harness.fixture.whenStable();

      const [first, second] = [...el().querySelectorAll('ul > li')];
      expect(first.querySelector('img')?.getAttribute('src')).toBe(resizedImageUrl(credit.imageUrl, 500));
      expect(first.querySelector('img')?.getAttribute('src')).toContain('/500px-');
      expect(first.querySelector('a')?.getAttribute('href')).toBe('/destinations/3');
      expect(el().querySelector('mt-photo-credit')).toBeNull();
      loadImages(el());
      await harness.fixture.whenStable();
      const line = first.querySelector<HTMLElement>('mt-photo-credit')!;
      expect([...line.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([credit.sourceUrl, credit.licenseUrl]);
      expect(line.textContent).toContain(credit.author);
      expect(line.textContent).toContain(credit.license);
      // The credit links are not nested in the image link
      expect(line.closest('a')).toBeNull();

      expect(second.querySelector('img')?.getAttribute('src')).toBe('https://example.org/riad.jpg');
      expect(second.querySelector('mt-photo-credit')).toBeNull();
    });

    it('replaces a photo by the zellige only after three failures, and drops its credit', async () => {
      const credit = PHOTO_CREDITS[1];
      await harness.navigateByUrl('/favorites');
      flush(http.expectOne((r) => r.url === BASE), page([
        favorite(1, targetSummary('DESTINATION', 3, { name: 'Salé', imageUrl: credit.imageUrl })),
      ]));
      await harness.fixture.whenStable();
      const item = el().querySelector('ul > li')!;

      failImage(item.querySelector('img')!);
      await harness.fixture.whenStable();

      expect(item.querySelector('img')).toBeNull();
      expect(item.querySelector('mt-zellige-placeholder.bg-zellige')?.getAttribute('aria-hidden')).toBe('true');
      expect(item.querySelector('mt-photo-credit')).toBeNull();
      expect(item.querySelector('a')?.getAttribute('href')).toBe('/destinations/3');
    });

    it('shows the empty state, the error state and a failed removal', async () => {
      await harness.navigateByUrl('/favorites');
      http.expectOne((r) => r.url === BASE).flush(null, { status: 500, statusText: 'Error' });
      await harness.fixture.whenStable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger vos favoris');

      el().querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
      await harness.fixture.whenStable();
      flush(http.expectOne((r) => r.url === BASE), page([favorite(1, targetSummary('EVENT', 7, { name: 'Festival Gnaoua' }))]));
      await harness.fixture.whenStable();
      el().querySelector<HTMLButtonElement>('li button')!.click();
      http.expectOne(`${BASE}/1`).flush(null, { status: 0, statusText: 'Unknown Error' });
      await harness.fixture.whenStable();
      expect(text()).toContain('« Festival Gnaoua » n’a pas pu être retiré');
      expect(el().querySelector('a[href="/catalog/events/7"]')).toBeTruthy();

      await harness.navigateByUrl('/favorites?page=2');
      flush(http.expectOne((r) => r.url === BASE && r.params.get('page') === '1'), page([], 1, 0));
      await harness.fixture.whenStable();
      expect(text()).toContain('Aucun favori pour le moment');
    });
  });

  describe('toggle', () => {
    let fixture: ComponentFixture<FavoriteToggle>;
    const el = () => fixture.nativeElement as HTMLElement;
    const create = async (kind: 'destination' | 'listing', id: number) => {
      fixture = TestBed.createComponent(FavoriteToggle);
      fixture.componentRef.setInput('kind', kind);
      fixture.componentRef.setInput('targetId', id);
      fixture.componentRef.setInput('name', 'Riad Yasmine');
      await fixture.whenStable();
    };
    const button = () => el().querySelector<HTMLButtonElement>('button')!;

    it('renders nothing and calls nothing for a visitor', async () => {
      await create('listing', 5);
      expect(el().querySelector('button')).toBeNull();
      expect(el().classList).toContain('hidden');
    });

    it('adds and removes a favourite', async () => {
      await signIn(http);
      await create('listing', 5);
      expect(button().disabled).toBe(true);
      flush(http.expectOne((r) => r.url === BASE), page([], 0, 0, 100));
      await fixture.whenStable();

      expect(button().textContent).toContain('Ajouter aux favoris');
      button().click();
      const add = http.expectOne({ method: 'POST', url: BASE });
      expect(add.request.body).toEqual({ listingId: 5 });
      flush(add, favorite(12, targetSummary('ACCOMMODATION', 5)));
      await fixture.whenStable();
      expect(button().textContent).toContain('Dans vos favoris');
      expect(button().getAttribute('aria-label')).toBe('Retirer « Riad Yasmine » des favoris');
      expect(el().textContent).toContain('Ajouté à vos favoris.');

      button().click();
      http.expectOne({ method: 'DELETE', url: `${BASE}/12` }).flush(null);
      await fixture.whenStable();
      expect(button().textContent).toContain('Ajouter aux favoris');
    });

    it('treats a duplicate (409) as an existing favourite', async () => {
      await signIn(http);
      await create('destination', 3);
      flush(http.expectOne((r) => r.url === BASE), page([], 0, 0, 100));
      await fixture.whenStable();

      button().click();
      http.expectOne({ method: 'POST', url: BASE }).flush(conflict, { status: 409, statusText: 'Conflict' });
      flush(http.expectOne((r) => r.method === 'GET' && r.url === BASE), page([favorite(30, targetSummary('DESTINATION', 3))], 0, 1, 100));
      await fixture.whenStable();

      expect(button().textContent).toContain('Dans vos favoris');
      expect(el().textContent).toContain('déjà dans vos favoris');
      button().click();
      http.expectOne({ method: 'DELETE', url: `${BASE}/30` }).flush(null);
    });
  });
});
