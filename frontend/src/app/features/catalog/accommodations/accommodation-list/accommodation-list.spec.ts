import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../../environments/environment';
import { Destination } from '../../../../core/api/destination';
import { accommodation, page } from '../accommodation.testing';
import AccommodationList from './accommodation-list';

const API = `${environment.apiBaseUrl}/accommodations`;
const DESTINATIONS = `${environment.apiBaseUrl}/destinations`;

const chefchaouen = { id: 1, name: 'Chefchaouen', city: 'Chefchaouen', region: 'Tanger-Tétouan-Al Hoceïma' } as Destination;

describe('AccommodationList', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  const element = () => harness.routeNativeElement!;
  const stable = () => harness.fixture.whenStable();
  const heading = () => element().querySelector('#accommodations-results-title')!;
  const cardNames = () => [...element().querySelectorAll('mt-accommodation-card h3')].map((h) => h.textContent?.trim());
  const buttonByText = (text: string) =>
    [...element().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text);
  const nextRequest = (): TestRequest => http.expectOne((r) => r.url === API);

  /** Opens the page and answers the destination options request. */
  const open = async (url: string, destinations: unknown = page([chefchaouen])) => {
    await harness.navigateByUrl(url);
    await stable();
    const options = http.expectOne((r) => r.url === DESTINATIONS);
    if (destinations instanceof Error) {
      options.flush(null, { status: 500, statusText: 'Error' });
    } else {
      options.flush(destinations as object);
    }
    await stable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'catalog/accommodations', component: AccommodationList }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  it('loads the destination options once: the largest API page, by name', async () => {
    await open('/catalog/accommodations');

    nextRequest().flush(page([]));
    await stable();
    expect(element().querySelector('#accommodation-filter-destination')?.textContent).toContain('Chefchaouen');
  });

  it('sends the URL filters to GET /api/accommodations, page converted to 0-based', async () => {
    await open('/catalog/accommodations?destinationId=1&accommodationType=RIAD&minStars=3&maxPrice=900&sort=pricePerNight,asc&page=2');

    const req = nextRequest();
    expect(req.request.params.toString()).toBe(
      'destinationId=1&accommodationType=RIAD&minStars=3&maxPrice=900&page=1&size=12&sort=pricePerNight,asc',
    );
    req.flush(page([accommodation(13)], 1, 13));
    await stable();
    expect(cardNames()).toEqual(['Riad 13']);
  });

  it('corrects an invalid URL before loading', async () => {
    await open('/catalog/accommodations?minStars=9&accommodationType=CASTLE&sort=name,asc');

    expect(router.url).toBe('/catalog/accommodations');
    const req = nextRequest();
    expect(req.request.params.toString()).toBe('page=0&size=12&sort=name,asc');
    req.flush(page([]));
  });

  it('shows the loading state, then the count and the cards', async () => {
    await open('/catalog/accommodations');

    expect(heading().textContent).toContain('Chargement des hébergements');
    expect(element().querySelector('[aria-busy="true"]')).toBeTruthy();
    nextRequest().flush(page([accommodation(1), accommodation(2)]));
    await stable();

    expect(heading().textContent?.trim()).toBe('2 hébergements');
    expect(cardNames()).toEqual(['Riad 1', 'Riad 2']);
    expect(element().querySelector('mt-pagination')).toBeNull();
  });

  it('paginates with links that keep the filters', async () => {
    await open('/catalog/accommodations?minStars=4');

    nextRequest().flush(page(Array.from({ length: 12 }, (_, i) => accommodation(i + 1)), 0, 30));
    await stable();

    const next = element().querySelector<HTMLAnchorElement>('mt-pagination a[rel="next"]')!;
    expect(next.getAttribute('href')).toBe('/catalog/accommodations?minStars=4&page=2');
  });

  it('distinguishes an empty catalog from a search without results', async () => {
    await open('/catalog/accommodations');
    nextRequest().flush(page([]));
    await stable();
    expect(element().textContent).toContain('Aucun hébergement disponible pour le moment');

    await harness.navigateByUrl('/catalog/accommodations?maxPrice=100');
    await stable();
    nextRequest().flush(page([]));
    await stable();
    expect(element().textContent).toContain('Aucun hébergement ne correspond à votre recherche');

    buttonByText('Effacer les filtres')!.click();
    await stable();
    expect(router.url).toBe('/catalog/accommodations');
    nextRequest().flush(page([]));
  });

  it('shows the API error and retries', async () => {
    await open('/catalog/accommodations');
    nextRequest().flush({ status: 500, message: 'Erreur interne' }, { status: 500, statusText: 'Server Error' });
    await stable();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger les hébergements');
    buttonByText('Réessayer')!.click();
    await stable();
    nextRequest().flush(page([accommodation(1)]));
    await stable();
    expect(cardNames()).toEqual(['Riad 1']);
  });

  it('goes to the last page when the requested one no longer exists', async () => {
    await open('/catalog/accommodations?page=5');
    nextRequest().flush(page([], 4, 13));
    await stable();

    expect(router.url).toBe('/catalog/accommodations?page=2');
    nextRequest().flush(page([accommodation(13)], 1, 13));
  });

  it('still works when the destination options cannot be loaded', async () => {
    await open('/catalog/accommodations', new Error('500'));
    nextRequest().flush(page([accommodation(1)]));
    await stable();

    expect(cardNames()).toEqual(['Riad 1']);
    expect(element().querySelector<HTMLSelectElement>('#accommodation-filter-destination')?.disabled).toBe(true);
  });

  it('writes a filter change to the URL, back to page 1', async () => {
    await open('/catalog/accommodations?page=2');
    nextRequest().flush(page([accommodation(13)], 1, 13));
    await stable();

    const select = element().querySelector<HTMLSelectElement>('#accommodation-filter-type')!;
    select.value = 'HOTEL';
    select.dispatchEvent(new Event('change'));
    await stable();

    expect(router.url).toBe('/catalog/accommodations?accommodationType=HOTEL');
    expect(nextRequest().request.params.get('page')).toBe('0');
  });
});
