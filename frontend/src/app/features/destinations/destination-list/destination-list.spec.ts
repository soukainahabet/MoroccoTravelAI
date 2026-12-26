import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../environments/environment';
import { Destination } from '../../../core/api/destination';
import { PageResponse } from '../../../core/api/page';
import DestinationList from './destination-list';

const API = `${environment.apiBaseUrl}/destinations`;

const destination = (id: number, overrides: Partial<Destination> = {}): Destination => ({
  id,
  name: `Destination ${id}`,
  description: `Description ${id}`,
  city: 'Marrakech',
  region: 'Marrakech-Safi',
  category: 'CITY',
  imageUrl: null,
  latitude: null,
  longitude: null,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  ...overrides,
});

const page = (content: Destination[], number: number, totalElements: number, size = 12): PageResponse<Destination> => {
  const totalPages = Math.ceil(totalElements / size);
  return { content, number, size, totalElements, totalPages, first: number === 0, last: number >= totalPages - 1 };
};

describe('DestinationList', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  const element = () => harness.routeNativeElement!;
  const stable = () => harness.fixture.whenStable();
  const heading = () => element().querySelector('#destinations-results-title')!;
  const cardNames = () => [...element().querySelectorAll('mt-destination-card h3')].map((h) => h.textContent?.trim());
  const buttonByText = (text: string) =>
    [...element().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text);

  /** Next pending request to one of the two endpoints. */
  const nextRequest = (): TestRequest => http.expectOne((r) => r.url === API || r.url === `${API}/search`);

  const open = async (url: string) => {
    await harness.navigateByUrl(url);
    await stable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'destinations', component: DestinationList }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  describe('URL → backend request', () => {
    it('lists everything through GET /api/destinations without criteria', async () => {
      await open('/destinations');

      const req = nextRequest();
      expect(req.request.url).toBe(API);
      expect(req.request.params.toString()).toBe('page=0&size=12&sort=name,asc');
      req.flush(page([], 0, 0));
    });

    it('keeps the homepage criteria and uses /search', async () => {
      await open('/destinations?name=marr&category=MEDINA');

      const req = nextRequest();
      expect(req.request.url).toBe(`${API}/search`);
      expect(req.request.params.toString()).toBe('name=marr&category=MEDINA&page=0&size=12&sort=name,asc');
      req.flush(page([], 0, 0));
    });

    it('sends city, region, sort and converts the 1-based page to the 0-based API page', async () => {
      await open('/destinations?city=F%C3%A8s&region=F%C3%A8s-Mekn%C3%A8s&sort=createdAt,desc&page=3');

      const req = nextRequest();
      expect(req.request.params.get('city')).toBe('Fès');
      expect(req.request.params.get('region')).toBe('Fès-Meknès');
      expect(req.request.params.get('sort')).toBe('createdAt,desc');
      expect(req.request.params.get('page')).toBe('2');
      expect(req.request.params.get('size')).toBe('12');
      req.flush(page([destination(25)], 2, 30));
      await stable();

      expect(element().textContent).toContain('Page 3 sur 3');
    });

    it('corrects invalid parameters in the URL instead of sending them to the API', async () => {
      await open('/destinations?category=FOO&page=abc&sort=price,asc&name=%20%20&utm=x');

      expect(router.url).toBe('/destinations?utm=x');
      const req = nextRequest();
      expect(req.request.url).toBe(API);
      expect(req.request.params.toString()).toBe('page=0&size=12&sort=name,asc');
      req.flush(page([], 0, 0));
    });

    it('goes to the last page when the requested page is beyond it', async () => {
      await open('/destinations?category=DESERT&page=9');

      nextRequest().flush(page([], 8, 30));
      await stable();

      expect(router.url).toBe('/destinations?category=DESERT&page=3');
      const req = nextRequest();
      expect(req.request.params.get('page')).toBe('2');
      req.flush(page([destination(25)], 2, 30));
      await stable();
      expect(cardNames()).toEqual(['Destination 25']);
    });

    it('goes back to page 1 when filters leave no result beyond the first page', async () => {
      await open('/destinations?name=zzz&page=2');

      nextRequest().flush(page([], 1, 0));
      await stable();

      expect(router.url).toBe('/destinations?name=zzz');
      nextRequest().flush(page([], 0, 0));
    });
  });

  describe('display states', () => {
    it('shows a busy skeleton while loading', async () => {
      await open('/destinations');

      expect(heading().textContent?.trim()).toBe('Chargement des destinations…');
      expect(element().querySelector('section[aria-busy="true"]')).toBeTruthy();
      expect(element().querySelectorAll('ul[aria-hidden="true"] li')).toHaveLength(6);
      nextRequest().flush(page([], 0, 0));
    });

    it('shows the cards, the result count and the pagination', async () => {
      await open('/destinations');
      nextRequest().flush(page([destination(1), destination(2, { name: 'Chefchaouen' })], 0, 24));
      await stable();

      expect(heading().textContent?.trim()).toBe('24 destinations');
      expect(element().querySelector('section[aria-busy="true"]')).toBeNull();
      expect(cardNames()).toEqual(['Destination 1', 'Chefchaouen']);
      expect(element().querySelector('mt-pagination nav')?.getAttribute('aria-label')).toBe('Pages des destinations');
    });

    it('uses the singular and hides the pagination for a single page', async () => {
      await open('/destinations');
      nextRequest().flush(page([destination(1)], 0, 1));
      await stable();

      expect(heading().textContent?.trim()).toBe('1 destination');
      expect(element().querySelector('mt-pagination')).toBeNull();
    });

    it('shows an empty state with a reset action when filters match nothing', async () => {
      await open('/destinations?name=zzz&sort=city,asc');
      nextRequest().flush(page([], 0, 0));
      await stable();

      expect(element().textContent).toContain('Aucune destination ne correspond à votre recherche');
      buttonByText('Effacer les filtres')!.click();
      await stable();

      expect(router.url).toBe('/destinations?sort=city,asc');
      nextRequest().flush(page([destination(1)], 0, 1));
    });

    it('shows a neutral empty state when the catalog itself is empty', async () => {
      await open('/destinations');
      nextRequest().flush(page([], 0, 0));
      await stable();

      expect(element().textContent).toContain('Aucune destination disponible pour le moment');
      expect(buttonByText('Effacer les filtres')).toBeUndefined();
    });

    it('shows the backend error message and retries on demand', async () => {
      await open('/destinations?city=F%C3%A8s');
      nextRequest().flush(
        { timestamp: '', status: 503, error: 'Service Unavailable', message: 'Service temporairement indisponible', path: '' },
        { status: 503, statusText: 'Service Unavailable' },
      );
      await stable();

      const alert = element().querySelector('[role="alert"]')!;
      expect(alert.textContent).toContain('Service temporairement indisponible');
      expect(heading().textContent?.trim()).toBe('Résultats indisponibles');

      buttonByText('Réessayer')!.click();
      await stable();
      const retry = nextRequest();
      expect(retry.request.params.get('city')).toBe('Fès');
      retry.flush(page([destination(1)], 0, 1));
      await stable();

      expect(element().querySelector('[role="alert"]')).toBeNull();
      expect(cardNames()).toEqual(['Destination 1']);
    });

    it('explains a network failure', async () => {
      await open('/destinations');
      nextRequest().error(new ProgressEvent('error'), { status: 0 });
      await stable();

      expect(element().querySelector('[role="alert"]')?.textContent).toContain('Impossible de joindre le serveur');
    });
  });

  describe('URL synchronisation', () => {
    it('writes filter changes to the URL, back to page 1, and reloads', async () => {
      await open('/destinations?sort=city,asc&page=2');
      nextRequest().flush(page([destination(13)], 1, 13));
      await stable();

      const select = element().querySelector<HTMLSelectElement>('#destination-filter-category')!;
      select.value = 'BEACH';
      select.dispatchEvent(new Event('change'));
      await stable();

      expect(router.url).toBe('/destinations?sort=city,asc&category=BEACH');
      const req = nextRequest();
      expect(req.request.params.toString()).toBe('category=BEACH&page=0&size=12&sort=city,asc');
      req.flush(page([], 0, 0));
    });

    it('writes the sort to the URL (default sort is left out)', async () => {
      await open('/destinations?sort=createdAt,desc');
      nextRequest().flush(page([], 0, 0));
      await stable();

      const select = element().querySelector<HTMLSelectElement>('#destination-filter-sort')!;
      select.value = 'name,asc';
      select.dispatchEvent(new Event('change'));
      await stable();

      expect(router.url).toBe('/destinations');
      nextRequest().flush(page([], 0, 0));
    });

    it('filters by the exact city or region of a card', async () => {
      await open('/destinations?page=2');
      nextRequest().flush(page([destination(13, { city: 'Agadir', region: 'Souss-Massa' })], 1, 13));
      await stable();

      element().querySelector<HTMLButtonElement>('button[aria-label="Filtrer par région : Souss-Massa"]')!.click();
      await stable();
      expect(router.url).toBe('/destinations?region=Souss-Massa');
      nextRequest().flush(page([destination(13, { city: 'Agadir', region: 'Souss-Massa' })], 0, 1));
      await stable();

      element().querySelector<HTMLButtonElement>('button[aria-label="Filtrer par ville : Agadir"]')!.click();
      await stable();
      expect(router.url).toBe('/destinations?region=Souss-Massa&city=Agadir');
      const req = nextRequest();
      expect(req.request.url).toBe(`${API}/search`);
      expect(req.request.params.get('city')).toBe('Agadir');
      expect(req.request.params.get('region')).toBe('Souss-Massa');
      req.flush(page([], 0, 0));
    });

    it('follows browser navigation between pages and focuses the results heading', async () => {
      await open('/destinations?category=CITY');
      nextRequest().flush(page([destination(1)], 0, 30));
      await stable();
      expect(document.activeElement).not.toBe(heading());

      element().querySelector<HTMLAnchorElement>('mt-pagination a[rel="next"]')!.click();
      await stable();
      expect(router.url).toBe('/destinations?category=CITY&page=2');
      const req = nextRequest();
      expect(req.request.params.get('page')).toBe('1');
      req.flush(page([destination(13)], 1, 30));
      await stable();

      expect(cardNames()).toEqual(['Destination 13']);
      expect(document.activeElement).toBe(heading());
    });

    it('does not move the focus when only the filters change', async () => {
      await open('/destinations');
      nextRequest().flush(page([destination(1)], 0, 30));
      await stable();

      await open('/destinations?category=BEACH');
      nextRequest().flush(page([destination(2)], 0, 1));
      await stable();

      expect(document.activeElement).not.toBe(heading());
    });
  });
});
