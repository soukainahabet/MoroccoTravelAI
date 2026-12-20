import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../../environments/environment';
import { page } from '../../accommodations/accommodation.testing';
import { restaurant } from '../../shared/catalog.testing';
import RestaurantList from './restaurant-list';

const API = `${environment.apiBaseUrl}/restaurants`;
const DESTINATIONS = `${environment.apiBaseUrl}/destinations`;

describe('RestaurantList', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  const element = () => harness.routeNativeElement!;
  const stable = () => harness.fixture.whenStable();
  const nextRequest = (): TestRequest => http.expectOne((r) => r.url === API);
  const cards = () => [...element().querySelectorAll('mt-catalog-card')];
  const button = (text: string) => [...element().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text);

  const open = async (url: string) => {
    await harness.navigateByUrl(url);
    await stable();
    http.expectOne((r) => r.url === DESTINATIONS).flush(page([{ id: 4, name: 'Essaouira' }]));
    await stable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'catalog/restaurants', component: RestaurantList }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  it('sends the URL filters to GET /api/restaurants and shows the cards', async () => {
    await open('/catalog/restaurants?cuisine=maroc&priceRange=MODERATE&destinationId=4&sort=averagePrice,asc&page=2');

    const req = nextRequest();
    expect(req.request.params.toString()).toBe('cuisine=maroc&destinationId=4&priceRange=MODERATE&page=1&size=12&sort=averagePrice,asc');
    req.flush(page([restaurant(13, { cuisine: 'Marocaine', priceRange: 'MODERATE', averagePrice: 180 })], 1, 13));
    await stable();

    expect(element().querySelector('#restaurants-results-title')?.textContent?.trim()).toBe('13 restaurants');
    const card = cards()[0];
    expect(card.querySelector('h3 a')?.getAttribute('href')).toBe('/catalog/restaurants/13');
    expect(card.textContent?.replace(/\s+/g, ' ')).toContain('Prix moyen 180 MAD');
    expect(card.textContent).toContain('Prix moyens');
  });

  it('corrects an invalid URL before loading', async () => {
    await open('/catalog/restaurants?priceRange=CHEAP&sort=name,asc&page=abc');

    expect(router.url).toBe('/catalog/restaurants');
    expect(nextRequest().request.params.toString()).toBe('page=0&size=12&sort=name,asc');
  });

  it('shows loading, then the empty states with and without filters', async () => {
    await open('/catalog/restaurants');
    expect(element().querySelector('[aria-busy="true"]')).toBeTruthy();
    nextRequest().flush(page([]));
    await stable();
    expect(element().textContent).toContain('Aucun restaurant disponible pour le moment');

    await harness.navigateByUrl('/catalog/restaurants?cuisine=fusion');
    await stable();
    nextRequest().flush(page([]));
    await stable();
    expect(element().textContent).toContain('Aucun restaurant ne correspond à votre recherche');
    button('Effacer les filtres')!.click();
    await stable();
    expect(router.url).toBe('/catalog/restaurants');
    nextRequest().flush(page([]));
  });

  it('shows the API error and retries', async () => {
    await open('/catalog/restaurants');
    nextRequest().flush({ status: 503, message: 'Service indisponible' }, { status: 503, statusText: 'Unavailable' });
    await stable();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Service indisponible');
    button('Réessayer')!.click();
    await stable();
    nextRequest().flush(page([restaurant(1)]));
    await stable();
    expect(cards()).toHaveLength(1);
  });

  it('paginates with links keeping the filters, and goes back to the last page when needed', async () => {
    await open('/catalog/restaurants?priceRange=LUXURY');
    nextRequest().flush(page(Array.from({ length: 12 }, (_, i) => restaurant(i + 1)), 0, 20));
    await stable();
    expect(element().querySelector('a[rel="next"]')?.getAttribute('href')).toBe('/catalog/restaurants?priceRange=LUXURY&page=2');

    await harness.navigateByUrl('/catalog/restaurants?priceRange=LUXURY&page=9');
    await stable();
    nextRequest().flush(page([], 8, 20));
    await stable();
    expect(router.url).toBe('/catalog/restaurants?priceRange=LUXURY&page=2');
    nextRequest().flush(page([restaurant(13)], 1, 20));
  });
});
