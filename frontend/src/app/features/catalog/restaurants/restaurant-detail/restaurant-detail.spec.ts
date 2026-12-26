import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../../environments/environment';
import { page } from '../../accommodations/accommodation.testing';
import { restaurant } from '../../shared/catalog.testing';
import RestaurantDetail from './restaurant-detail';

const API = environment.apiBaseUrl;

const DAR = restaurant(30, {
  name: 'Dar Yacout',
  description: 'Cuisine marocaine traditionnelle.',
  cuisine: 'Marocaine',
  priceRange: 'EXPENSIVE',
  averagePrice: 450,
  address: '79 Sidi Ahmed Soussi',
  latitude: 31.63,
  longitude: -7.98,
  openingHours: [
    { dayOfWeek: 'MONDAY', opensAt: '19:00:00', closesAt: '01:00:00' },
    { dayOfWeek: 'MONDAY', opensAt: '12:00:00', closesAt: '15:00:00' },
  ],
});

describe('RestaurantDetail', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const element = () => harness.routeNativeElement!;
  const text = () => element().textContent!.replace(/\s+/g, ' ');
  const stable = () => harness.fixture.whenStable();
  const get = (url: string): TestRequest => http.expectOne((r) => r.method === 'GET' && r.url === url);
  const h1 = () => element().querySelector('h1')?.textContent?.trim();

  const flushSecondary = (overrides: Record<string, unknown> = {}) => {
    const answers: Record<string, unknown> = {
      [`${API}/listings/30/media`]: [],
      [`${API}/reviews/summary`]: { targetType: 'RESTAURANT', targetId: 30, averageRating: null, reviewCount: 0 },
      [`${API}/reviews`]: page([]),
      ...overrides,
    };
    for (const [url, body] of Object.entries(answers)) {
      const req = get(url);
      if (body instanceof Error) {
        req.flush(null, { status: 500, statusText: 'Error' });
      } else {
        req.flush(body as Parameters<TestRequest['flush']>[0]);
      }
    }
  };

  const open = async (id: string) => {
    harness = await RouterTestingHarness.create();
    http = TestBed.inject(HttpTestingController);
    void harness.navigateByUrl(`/catalog/restaurants/${id}`);
    await stable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'catalog/restaurants/:id', component: RestaurantDetail }], withComponentInputBinding()),
      ],
    });
  });

  afterEach(() => http.verify());

  it('shows the restaurant, its facts, its opening hours and sets the title', async () => {
    await open('30');
    expect(element().querySelector('[aria-busy="true"]')).toBeTruthy();
    get(`${API}/restaurants/30`).flush(DAR);
    await stable();
    flushSecondary({
      [`${API}/reviews/summary`]: { targetType: 'RESTAURANT', targetId: 30, averageRating: 4.5, reviewCount: 2 },
    });
    await stable();

    expect(h1()).toBe('Dar Yacout');
    expect(TestBed.inject(Title).getTitle()).toBe('Dar Yacout · MoroccoTravelAI');
    expect(element().querySelector('nav[aria-label="Fil d\'Ariane"] a[href="/catalog/restaurants"]')).toBeTruthy();
    expect(text()).toContain('Haut de gamme');
    expect(text()).toContain('(2 avis)');
    expect(text()).toContain('Prix moyen 450 MAD');
    expect(element().querySelector('aside a[href="/catalog/restaurants?cuisine=Marocaine"]')).toBeTruthy();
    expect(element().querySelector('aside a[href="/destinations/4"]')).toBeTruthy();
    expect(element().querySelector('aside a[href^="https://www.openstreetmap.org/"]')).toBeTruthy();
    expect(element().querySelector('aside a[href="/catalog/restaurants?destinationId=4"]')?.textContent).toContain('Autres restaurants à Essaouira');

    const hours = element().querySelector<HTMLElement>('section[aria-labelledby="restaurant-hours-title"]')!;
    expect(hours.querySelector('dd')?.textContent?.trim()).toBe('12 h – 15 h · 19 h – 1 h');
    expect(hours.querySelectorAll('dd')[1].textContent?.trim()).toBe('Non communiqué');
  });

  it('asks the media, rating and reviews of this listing, and survives their failures', async () => {
    await open('30');
    get(`${API}/restaurants/30`).flush(restaurant(30));
    await stable();
    const reviews = get(`${API}/reviews`);
    expect(reviews.request.params.toString()).toBe('listingId=30&page=0&size=3&sort=createdAt,desc');
    expect(get(`${API}/reviews/summary`).request.params.toString()).toBe('listingId=30');
    reviews.flush(null, { status: 500, statusText: 'Error' });
    get(`${API}/listings/30/media`).flush(null, { status: 500, statusText: 'Error' });
    await stable();

    expect(h1()).toBe('Restaurant 30');
    expect(text()).toContain("Les avis n'ont pas pu être chargés.");
    expect(element().querySelector('#restaurant-hours-title')).toBeNull();
    expect(element().querySelector('#listing-gallery-title')).toBeNull();
  });

  it('shows the gallery photos in order', async () => {
    await open('30');
    get(`${API}/restaurants/30`).flush(restaurant(30));
    await stable();
    const media = (id: number, position: number) => ({ id, mediaType: 'IMAGE', url: `https://img.example.org/${id}.jpg`, caption: null, position });
    flushSecondary({ [`${API}/listings/30/media`]: [media(1, 2), media(2, 1)] });
    await stable();

    expect([...element().querySelectorAll('#listing-gallery-title ~ ul img')].map((i) => i.getAttribute('src'))).toEqual([
      'https://img.example.org/2.jpg',
      'https://img.example.org/1.jpg',
    ]);
  });

  it('shows "not found" for a 404 and for an invalid id (without request)', async () => {
    await open('999');
    get(`${API}/restaurants/999`).flush(null, { status: 404, statusText: 'Not Found' });
    await stable();
    expect(h1()).toBe('Restaurant introuvable');
    expect(TestBed.inject(Title).getTitle()).toBe('Restaurant introuvable · MoroccoTravelAI');
    expect(element().querySelector('a[href="/catalog/restaurants"]')).toBeTruthy();

    await harness.navigateByUrl('/catalog/restaurants/abc');
    await stable();
    expect(h1()).toBe('Restaurant introuvable');
  });

  it('offers a retry after a network error', async () => {
    await open('30');
    get(`${API}/restaurants/30`).flush(null, { status: 0, statusText: 'Unknown Error' });
    await stable();
    expect(h1()).toBe('Restaurant indisponible');

    [...element().querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Réessayer')!.click();
    await stable();
    get(`${API}/restaurants/30`).flush(DAR);
    await stable();
    flushSecondary();
    await stable();
    expect(h1()).toBe('Dar Yacout');
  });
});
