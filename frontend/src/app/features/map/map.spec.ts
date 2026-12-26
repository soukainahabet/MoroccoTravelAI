import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../environments/environment';
import { Destination } from '../../core/api/destination';
import { filterDestinations, hasCoordinates, MapPoint, presentCategories } from './map-data';
import MapPage from './map-page/map-page';
import { MapView } from './map-view/map-view';
import { failImage, loadImages } from '../../shared/images/image.testing';
import { resizedImageUrl } from '../../shared/images/image-url';
import { PHOTO_CREDITS } from '../destinations/photo-credits';

const API = environment.apiBaseUrl;

function destination(id: number, overrides: Partial<Destination> = {}): Destination {
  return {
    id,
    name: `Destination ${id}`,
    description: 'Une destination du Maroc.',
    city: 'Fès',
    region: 'Fès-Meknès',
    category: 'CITY',
    imageUrl: null,
    latitude: 34.03,
    longitude: -5.0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

function page(content: Destination[], number = 0, totalPages = 1) {
  return { content, number, size: 100, totalElements: content.length, totalPages, first: number === 0, last: number >= totalPages - 1 };
}

const nextTick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('map data', () => {
  it('keeps only real coordinates', () => {
    expect(hasCoordinates(destination(1))).toBe(true);
    expect(hasCoordinates(destination(2, { latitude: null }))).toBe(false);
    expect(hasCoordinates(destination(3, { longitude: Number.NaN }))).toBe(false);
    expect(hasCoordinates(destination(4, { latitude: 120 }))).toBe(false);
  });

  it('filters by category and by name, city or region, ignoring accents and case', () => {
    const all = [
      destination(1, { name: 'Fès el-Bali', category: 'MEDINA' }),
      destination(2, { name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi', category: 'BEACH' }),
    ];
    expect(filterDestinations(all, null, 'fes').map((d) => d.id)).toEqual([1]);
    expect(filterDestinations(all, null, 'MARRAKECH').map((d) => d.id)).toEqual([2]);
    expect(filterDestinations(all, 'BEACH', '').map((d) => d.id)).toEqual([2]);
    expect(filterDestinations(all, 'MEDINA', 'essaouira')).toEqual([]);
  });

  it('lists only the categories present, in display order', () => {
    const all = [destination(1, { category: 'BEACH' }), destination(2, { category: 'CITY' }), destination(3, { category: 'BEACH' })];
    expect(presentCategories(all)).toEqual([
      { value: 'CITY', label: 'Ville', count: 1 },
      { value: 'BEACH', label: 'Plage', count: 2 },
    ]);
  });
});

@Component({
  imports: [MapView],
  template: `<div style="width: 800px; height: 600px"><mt-map-view [points]="points()" [selectedId]="selected()" (pointSelected)="picked = $event" /></div>`,
})
class MapHost {
  readonly points = signal<MapPoint[]>([
    { id: 1, name: 'Fès', latitude: 34.03, longitude: -5.0, category: 'CITY' },
    { id: 2, name: 'Merzouga', latitude: 31.1, longitude: -4.01, category: 'DESERT' },
  ]);
  readonly selected = signal<number | null>(null);
  readonly view = viewChild.required(MapView);
  picked: number | null = null;
}

describe('MapView', () => {
  it('draws one focusable marker per point, reports the selection and follows the points', async () => {
    const fixture = TestBed.createComponent(MapHost);
    const root: HTMLElement = fixture.nativeElement;
    await fixture.whenStable();
    for (let i = 0; i < 20 && !root.querySelector('.mt-marker'); i++) {
      await nextTick();
      await fixture.whenStable();
    }
    const markers = () => [...root.querySelectorAll<HTMLElement>('.mt-marker')];
    expect(markers().map((m) => m.getAttribute('aria-label'))).toEqual(['Fès : afficher la fiche', 'Merzouga : afficher la fiche']);
    expect(markers()[1].classList).toContain('mt-marker--desert');
    expect(markers()[0].getAttribute('tabindex')).toBe('0');

    markers()[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.componentInstance.picked).toBe(2);

    fixture.componentInstance.selected.set(2);
    await fixture.whenStable();
    expect(markers()[1].classList).toContain('mt-marker--selected');

    fixture.componentInstance.points.set([]);
    await fixture.whenStable();
    expect(markers()).toHaveLength(0);
    expect(root.querySelector('.leaflet-control-attribution')?.textContent).toContain('OpenStreetMap');
  });
});

describe('MapPage', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const el = () => harness.routeNativeElement!;
  const stable = () => harness.fixture.whenStable();
  const destinationsRequest = (): TestRequest => http.expectOne((r) => r.url === `${API}/destinations`);
  const button = (label: string) => [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim().startsWith(label))!;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: 'map', component: MapPage }], withComponentInputBinding())],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  it('reads every page of destinations and places only those with coordinates', async () => {
    await harness.navigateByUrl('/map');
    expect(el().textContent).toContain('Chargement des destinations…');
    const first = destinationsRequest();
    expect(first.request.params.toString()).toBe('page=0&size=100&sort=name,asc');
    first.flush(page([destination(1, { name: 'Agadir', category: 'BEACH' }), destination(2, { name: 'Ifrane', latitude: null, longitude: null, category: 'MOUNTAIN' })], 0, 2));
    const second = destinationsRequest();
    expect(second.request.params.get('page')).toBe('1');
    second.flush(page([destination(3, { name: 'Merzouga', category: 'DESERT' })], 1, 2));
    await stable();

    expect(el().querySelector('#map-results-title')?.textContent).toContain('3 destinations');
    expect(el().textContent).toContain('1 sans coordonnées GPS : absente de la carte.');
    expect([...el().querySelectorAll('fieldset button')].map((b) => b.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Toutes',
      'Plage (1)',
      'Montagne (1)',
      'Désert (1)',
    ]);
    // Ifrane has no marker: its row links to its page instead of the map.
    expect(el().querySelector('a[href="/destinations/2"]')).toBeTruthy();
  });

  it('filters by category and search through the URL, and shows the card of the chosen destination', async () => {
    await harness.navigateByUrl('/map?q=agad');
    destinationsRequest().flush(page([destination(1, { name: 'Agadir', category: 'BEACH', description: 'Plages et surf.' }), destination(3, { name: 'Merzouga', category: 'DESERT' })]));
    await stable();
    expect(el().querySelector('#map-results-title')?.textContent).toContain('1 destination');
    expect(el().querySelector<HTMLInputElement>('#map-search')?.value).toBe('agad');

    button('Désert').click();
    await stable();
    expect(TestBed.inject(Router).url).toBe('/map?q=agad&category=DESERT');
    expect(el().textContent).toContain('Aucune destination ne correspond à votre recherche.');
    button('Effacer les filtres').click();
    await stable();
    expect(TestBed.inject(Router).url).toBe('/map');

    button('Voir Agadir').click();
    await stable();
    const summary = http.expectOne((r) => r.url === `${API}/reviews/summary`);
    expect(summary.request.params.toString()).toBe('destinationId=1');
    summary.flush({ targetType: 'DESTINATION', targetId: 1, averageRating: 4.5, reviewCount: 12 });
    await stable();
    const card = el().querySelector('article')!;
    expect(card.querySelector('h2')?.textContent).toBe('Agadir');
    expect(card.textContent).toContain('Plage');
    expect(card.textContent).toContain('Fès, Fès-Meknès');
    expect(card.textContent).toContain('4,5 / 5');
    expect(card.textContent).toContain('Plages et surf.');
    expect(card.querySelector('a')?.getAttribute('href')).toBe('/destinations/1');

    button('Vue d’ensemble du Maroc').click();
    await stable();
    expect(el().querySelector('article')).toBeNull();
  });

  it('credits the photo of the chosen destination, and only a known photo', async () => {
    const credit = PHOTO_CREDITS[0];
    await harness.navigateByUrl('/map');
    destinationsRequest().flush(page([
      destination(1, { name: 'Agadir', imageUrl: credit.imageUrl }),
      destination(3, { name: 'Merzouga', imageUrl: 'https://example.org/merzouga.jpg' }),
    ]));
    await stable();

    button('Voir Agadir').click();
    await stable();
    http.expectOne((r) => r.url === `${API}/reviews/summary`).flush({ targetType: 'DESTINATION', targetId: 1, averageRating: null, reviewCount: 0 });
    await stable();
    let card = el().querySelector('article')!;
    expect(card.querySelector('img')?.getAttribute('src')).toBe(resizedImageUrl(credit.imageUrl, 500));
    expect(card.querySelector('mt-photo-credit')).toBeNull();
    loadImages(card);
    await stable();
    const line = card.querySelector<HTMLElement>('mt-photo-credit')!;
    // Hidden with the photo on small screens, visible with it from sm up
    expect(line.classList).toContain('sm:block');
    expect([...line.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([credit.sourceUrl, credit.licenseUrl]);
    expect(line.textContent).toContain(credit.author);
    expect(line.textContent).toContain(credit.license);
    expect(card.querySelector('a')?.getAttribute('href')).toBe('/destinations/1');

    button('Voir Merzouga').click();
    await stable();
    http.expectOne((r) => r.url === `${API}/reviews/summary`).flush({ targetType: 'DESTINATION', targetId: 3, averageRating: null, reviewCount: 0 });
    await stable();
    card = el().querySelector('article')!;
    expect(card.querySelector('img')?.getAttribute('src')).toBe('https://example.org/merzouga.jpg');
    expect(card.querySelector('mt-photo-credit')).toBeNull();

    // A photo given up after three failures leaves the panel without photo nor credit
    failImage(card.querySelector('img')!);
    await stable();
    expect(card.querySelector('img')).toBeNull();
    expect(card.querySelector('mt-photo-credit')).toBeNull();
    expect(card.querySelector('h2')?.textContent).toContain('Merzouga');
  });

  it('shows the empty state on the list and on the map', async () => {
    await harness.navigateByUrl('/map');
    destinationsRequest().flush(page([]));
    await stable();
    expect(el().textContent).toContain('Aucune destination n’est disponible pour le moment.');
    expect(el().textContent).toContain('Aucune destination à afficher pour le moment.');
  });

  it('shows the error state, with retry', async () => {
    await harness.navigateByUrl('/map');
    destinationsRequest().flush({ message: 'Service indisponible' }, { status: 503, statusText: 'Unavailable' });
    await harness.fixture.whenStable();
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger les destinations');
    button('Réessayer').click();
    await stable();
    destinationsRequest().flush(page([destination(1)]));
  });
});
