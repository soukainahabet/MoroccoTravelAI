import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { NearbyPlace, NearbyResponse } from '../../../core/api/nearby';
import { GeoResult, GeolocationService } from '../../../core/geo/geolocation.service';
import { environment } from '../../../../environments/environment';
import { MapPoint } from '../../map/map-data';
import { MapView } from '../../map/map-view/map-view';
import { CATALOG_ACTIVITIES, CATALOG_DESTINATIONS, CatalogPlace } from './nearby-catalog.testing';
import NearbyPage from './nearby-page';

const NEARBY_URL = `${environment.apiBaseUrl}/nearby`;
const MARRAKECH: GeoResult = {
  status: 'success',
  position: { latitude: 31.626, longitude: -7.989 },
};

/** Stand-in for the Leaflet map: exposes the points it receives and lets the test click a marker. */
@Component({
  selector: 'mt-map-view',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class MapViewStub {
  readonly points = input.required<readonly MapPoint[]>();
  readonly selectedId = input<number | null>(null);
  readonly label = input('');
  readonly fitToPoints = input(false);
  readonly pointSelected = output<number>();
}

function place(overrides: Partial<NearbyPlace>): NearbyPlace {
  return {
    type: 'RESTAURANT',
    id: 1,
    name: 'Lieu',
    category: null,
    cuisine: null,
    city: 'Marrakech',
    region: 'Marrakech-Safi',
    latitude: 31.627,
    longitude: -7.99,
    distanceMeters: 100,
    imageUrl: null,
    startDate: null,
    endDate: null,
    price: null,
    ...overrides,
  };
}

const PLACES: NearbyPlace[] = [
  place({
    type: 'RESTAURANT',
    id: 10,
    name: 'Café de la place',
    cuisine: 'Marocaine',
    distanceMeters: 22,
  }),
  place({
    type: 'EVENT',
    id: 13,
    name: 'Festival',
    category: 'FESTIVAL',
    distanceMeters: 52,
    startDate: '2026-12-20',
    endDate: '2026-12-24',
  }),
  place({ type: 'DESTINATION', id: 10, name: 'Médina', category: 'MEDINA', distanceMeters: 580 }),
  place({
    type: 'ACCOMMODATION',
    id: 11,
    name: 'Riad Yasmine',
    category: 'RIAD',
    distanceMeters: 1557,
  }),
];

function response(overrides: Partial<NearbyResponse> = {}): NearbyResponse {
  return {
    latitude: 31.626,
    longitude: -7.989,
    radiusKm: 10,
    limit: 20,
    truncated: false,
    places: PLACES,
    ...overrides,
  };
}

describe('NearbyPage', () => {
  let fixture: ComponentFixture<NearbyPage>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let currentPosition: ReturnType<typeof vi.fn<(decimals?: number) => Promise<GeoResult>>>;

  beforeEach(async () => {
    currentPosition = vi
      .fn<(decimals?: number) => Promise<GeoResult>>()
      .mockResolvedValue(MARRAKECH);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: GeolocationService, useValue: { currentPosition } },
      ],
    });
    TestBed.overrideComponent(NearbyPage, {
      remove: { imports: [MapView] },
      add: { imports: [MapViewStub] },
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(NearbyPage);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  /** The page chains promises that `whenStable()` does not track: let them settle, then render. */
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await fixture.whenStable();
  };
  const text = () => element.textContent!.replace(/\s+/g, ' ').trim();
  const button = (label: string) =>
    [...element.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent!.replace(/\s+/g, ' ').trim() === label,
    );
  const click = async (label: string) => {
    const target = button(label);
    expect(target, label).toBeTruthy();
    target!.click();
    await settle();
  };
  const nearbyRequest = (): TestRequest => http.expectOne((req) => req.url === NEARBY_URL);
  const listItems = () => [...element.querySelectorAll('ol li')];
  const itemText = (li: Element) => li.textContent!.replace(/\s+/g, ' ');
  const map = () =>
    fixture.debugElement.query((de) => de.componentInstance instanceof MapViewStub)
      ?.componentInstance as MapViewStub | undefined;
  const explore = async (body: NearbyResponse = response()) => {
    await click('Explorer autour de moi');
    nearbyRequest().flush(body);
    await settle();
  };

  it('asks nothing before the click: no GPS request, no API call', () => {
    expect(currentPosition).not.toHaveBeenCalled();
    http.expectNone(() => true);
    expect(button('Explorer autour de moi')).toBeTruthy();
    expect(text()).toContain('ni enregistrée ni conservée');
    expect(element.querySelector('h1')?.textContent).toContain('Autour de moi');
    expect(map()).toBeUndefined();
  });

  it('locates with three decimals, then lists the places sorted by the server with their distance', async () => {
    let answer!: (result: GeoResult) => void;
    currentPosition.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await click('Explorer autour de moi');
    expect(element.querySelector('[role="status"]')?.textContent).toContain(
      'Localisation en cours',
    );
    http.expectNone(() => true);
    expect(currentPosition).toHaveBeenCalledWith(3);

    answer(MARRAKECH);
    await settle();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Recherche des lieux');
    const request = nearbyRequest();
    expect(request.request.params.get('latitude')).toBe('31.626');
    expect(request.request.params.get('longitude')).toBe('-7.989');
    expect(request.request.params.get('radiusKm')).toBe('10');
    expect(request.request.params.has('types')).toBe(false);
    request.flush(response());
    await settle();

    const items = listItems();
    expect(items.map((li) => li.querySelector('a')!.textContent!.trim())).toEqual([
      'Café de la place',
      'Festival',
      'Médina',
      'Riad Yasmine',
    ]);
    expect(itemText(items[0])).toContain('Restaurants · Marocaine · Marrakech');
    expect(itemText(items[0])).toContain('20 m');
    expect(itemText(items[1])).toContain('du 20 déc');
    expect(itemText(items[2])).toContain('Destinations et monuments · Médina');
    expect(itemText(items[3])).toContain('1,6 km');
    expect(items.map((li) => li.querySelector('a')!.getAttribute('href'))).toEqual([
      '/catalog/restaurants/10',
      '/catalog/events/13',
      '/destinations/10',
      '/catalog/accommodations/11',
    ]);
    expect(text()).toContain('4 lieux à moins de 10 km');
  });

  it('shows exactly the listed places on the map, in the same order, and syncs the selection', async () => {
    await explore();

    const points = map()!.points();
    expect(points.map((p) => p.name)).toEqual(
      listItems().map((li) => li.querySelector('a')!.textContent!.trim()),
    );
    expect(points.map((p) => [p.latitude, p.longitude])).toEqual(
      PLACES.map((p) => [p.latitude, p.longitude]),
    );
    expect(new Set(points.map((p) => p.id)).size).toBe(PLACES.length); // restaurant 10 and destination 10 differ
    expect(map()!.fitToPoints()).toBe(true);
    expect(element.querySelector('.grid')?.className).toContain(
      'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]',
    );
    expect(element.querySelector('.nearby-map-empty')).toBeNull();

    map()!.pointSelected.emit(2);
    await settle();
    expect(map()!.selectedId()).toBe(2);
    expect(listItems()[2].getAttribute('aria-current')).toBe('true');

    listItems()[0].querySelector<HTMLButtonElement>('button')!.click();
    await settle();
    expect(map()!.selectedId()).toBe(0);
    expect(listItems()[2].getAttribute('aria-current')).toBeNull();
  });

  it('re-searches with the known position when the radius or the types change, without asking the GPS again', async () => {
    await explore();

    const select = element.querySelector<HTMLSelectElement>('#nearby-radius')!;
    select.value = '25';
    select.dispatchEvent(new Event('change'));
    await settle();
    let request = nearbyRequest();
    expect(request.request.params.get('radiusKm')).toBe('25');
    expect(request.request.params.get('latitude')).toBe('31.626');
    request.flush(response({ radiusKm: 25 }));
    await settle();

    await click('Restaurants');
    request = nearbyRequest();
    expect(request.request.params.get('types')).toBe('RESTAURANT');
    request.flush(response({ places: [PLACES[0]] }));
    await settle();

    await click('Événements');
    request = nearbyRequest();
    expect(request.request.params.get('types')).toBe('RESTAURANT,EVENT');
    request.flush(response({ places: PLACES.slice(0, 2) }));
    await settle();

    await click('Tous');
    request = nearbyRequest();
    expect(request.request.params.has('types')).toBe(false);
    request.flush(response());
    await settle();

    expect(currentPosition).toHaveBeenCalledTimes(1);
  });

  it('keeps at least one type selected', async () => {
    await explore();
    await click('Hébergements');
    nearbyRequest().flush(response({ places: [PLACES[3]] }));
    await settle();

    await click('Hébergements'); // the only selected type: nothing happens
    http.expectNone(() => true);
    expect(button('Hébergements')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('still shows the map, with zero point and a message on it, when no place is published within the radius', async () => {
    await explore(response({ places: [] }));
    expect(text()).toContain('Aucun lieu publié à moins de 10 km de votre position.');
    expect(listItems()).toHaveLength(0);
    expect(element.querySelector('ol')).toBeNull();
    expect(element.querySelector('.grid')?.className).not.toContain('lg:grid-cols-');

    expect(map()).toBeDefined();
    expect(map()!.points()).toEqual([]);
    expect(map()!.fitToPoints()).toBe(true);
    const overlay = element.querySelector('.nearby-map-empty');
    expect(overlay?.textContent?.trim()).toBe('Aucun lieu publié dans ce rayon.');
    expect(overlay?.parentElement?.querySelector('mt-map-view')).toBeTruthy();
  });

  it('removes the empty-map message once places are found again', async () => {
    await explore(response({ places: [] }));
    expect(element.querySelector('.nearby-map-empty')).toBeTruthy();

    const select = element.querySelector<HTMLSelectElement>('#nearby-radius')!;
    select.value = '50';
    select.dispatchEvent(new Event('change'));
    await settle();
    nearbyRequest().flush(response({ radiusKm: 50 }));
    await settle();

    expect(element.querySelector('.nearby-map-empty')).toBeNull();
    expect(listItems()).toHaveLength(4);
    expect(map()!.points()).toHaveLength(4);
  });

  it('says when only the closest places are shown', async () => {
    await explore(response({ truncated: true }));
    expect(text()).toContain('Seuls les 4 plus proches sont affichés.');
  });

  it('respects a refusal: explanation, no retry, no API call', async () => {
    currentPosition.mockResolvedValue({ status: 'error', reason: 'denied' });
    await click('Explorer autour de moi');
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Pour explorer les lieux autour de vous, autorisez la localisation',
    );
    expect(button('Réessayer')).toBeUndefined();
    http.expectNone(() => true);
  });

  it.each(['unavailable', 'timeout'] as const)(
    'offers a retry when the position is %s',
    async (reason) => {
      currentPosition.mockResolvedValueOnce({ status: 'error', reason });
      await click('Explorer autour de moi');
      expect(element.querySelector('[role="alert"]')).toBeTruthy();
      await click('Réessayer');
      nearbyRequest().flush(response());
      await settle();
      expect(listItems()).toHaveLength(4);
    },
  );

  it('shows the server message for a position outside Morocco, without retry', async () => {
    await click('Explorer autour de moi');
    nearbyRequest().flush(
      {
        status: 400,
        message: 'Exploration à proximité disponible uniquement pour une position au Maroc',
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'uniquement pour une position au Maroc',
    );
    expect(button('Réessayer')).toBeUndefined();
  });

  it('retries a server error with the same position', async () => {
    await click('Explorer autour de moi');
    nearbyRequest().flush(
      { status: 500, message: 'Une erreur interne est survenue' },
      { status: 500, statusText: 'Error' },
    );
    await settle();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Une erreur interne est survenue',
    );

    await click('Réessayer');
    nearbyRequest().flush(response());
    await settle();
    expect(listItems()).toHaveLength(4);
    expect(currentPosition).toHaveBeenCalledTimes(1);
  });

  it.each([404, 401])(
    'explains a %i (endpoint not exposed by the running server)',
    async (status) => {
      await click('Explorer autour de moi');
      nearbyRequest().flush(
        { status, message: 'Ressource introuvable' },
        { status, statusText: 'Error' },
      );
      await settle();
      expect(element.querySelector('[role="alert"]')?.textContent).toContain(
        `L’exploration à proximité n’est pas disponible sur le serveur pour le moment (erreur ${status})`,
      );
    },
  );

  it('handles a network error', async () => {
    await click('Explorer autour de moi');
    nearbyRequest().error(new ProgressEvent('error'));
    await settle();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain(
      'Impossible de joindre le serveur',
    );
    expect(button('Réessayer')).toBeTruthy();
  });

  it('ignores a stale response when a newer search was started', async () => {
    await explore();
    const select = element.querySelector<HTMLSelectElement>('#nearby-radius')!;
    select.value = '5';
    select.dispatchEvent(new Event('change'));
    await settle();
    const first = nearbyRequest();
    // A second search starts before the first answers (direct call: the controls are disabled while loading).
    void fixture.componentInstance.search();
    await settle();
    const second = nearbyRequest();
    second.flush(response({ places: [PLACES[0]] }));
    await settle();
    first.flush(response());
    await settle();
    expect(listItems()).toHaveLength(1);
  });

  it('stores nothing in the browser', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    await explore();
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it('shows every type in one list ordered by distance only, even if the server order is not, without duplicates', async () => {
    const mixed: NearbyPlace[] = [
      place({ type: 'EVENT', id: 13, name: 'Festival', category: 'FESTIVAL', distanceMeters: 900, startDate: '2026-12-20', endDate: '2026-12-24' }),
      place({ type: 'ACTIVITY', id: 8, name: 'Tour Hassan', category: 'MONUMENT', distanceMeters: 1700 }),
      place({ type: 'DESTINATION', id: 431, name: 'Rabat', category: 'CITY', distanceMeters: 50 }),
      place({ type: 'ACCOMMODATION', id: 79, name: 'Riad Kalaa', category: 'RIAD', distanceMeters: 700 }),
      place({ type: 'RESTAURANT', id: 65, name: 'Dar Naji', cuisine: 'Marocaine', distanceMeters: 90 }),
      place({ type: 'ACTIVITY', id: 3, name: 'Quad', category: 'ADVENTURE', distanceMeters: 90 }),
      place({ type: 'RESTAURANT', id: 65, name: 'Dar Naji', cuisine: 'Marocaine', distanceMeters: 90 }),
    ];
    await explore(response({ places: mixed }));

    const names = listItems().map((li) => li.querySelector('a')!.textContent!.trim());
    expect(names).toEqual(['Rabat', 'Dar Naji', 'Quad', 'Riad Kalaa', 'Festival', 'Tour Hassan']);
    // One flat list: no section, heading or group per type.
    expect(element.querySelectorAll('ol')).toHaveLength(1);
    expect(element.querySelectorAll('ol h2, ol h3, ol [role="group"]')).toHaveLength(0);
    // Distances shown in increasing order, and the summary counts each place once.
    expect(listItems().map((li) => li.querySelector('.tabular-nums')!.textContent!.trim())).toEqual([
      '50 m', '90 m', '90 m', '700 m', '900 m', '1,7 km',
    ]);
    expect(text()).toContain('6 lieux à moins de 10 km, du plus proche au plus éloigné.');
    // The map gets the same places in the same order (marker id = index in the list).
    expect(map()!.points().map((p) => p.name)).toEqual(names);
    // Every card keeps both buttons.
    for (const li of listItems()) {
      expect([...li.querySelectorAll('button')].map((b) => b.textContent!.trim())).toEqual(['Voir sur la carte', 'Réserver à proximité']);
    }
  });

  describe('Réserver à proximité', () => {
    const aroundButtons = () => [...element.querySelectorAll<HTMLButtonElement>('.nearby-around')];
    const dialog = () => element.querySelector('[role="dialog"]');

    it('offers "Voir sur la carte" and "Réserver à proximité" on every card', async () => {
      await explore();
      const items = listItems();
      expect(aroundButtons()).toHaveLength(items.length);
      items.forEach((li, index) => {
        const buttons = [...li.querySelectorAll('button')].map((b) => b.textContent!.trim());
        expect(buttons, String(index)).toEqual(['Voir sur la carte', 'Réserver à proximité']);
      });
      expect(items[2].querySelector('.nearby-around')!.getAttribute('aria-label')).toBe('Réserver à proximité de Médina');
      expect(items[2].querySelector('.nearby-around')!.getAttribute('aria-haspopup')).toBe('dialog');
      expect(dialog()).toBeNull();
    });

    it('opens the panel on the landmark coordinates, without a new GPS request, and gives the focus back on close', async () => {
      await explore();
      document.body.appendChild(element);
      const opener = aroundButtons()[2];
      opener.focus();
      opener.click();
      await settle();

      expect(dialog()).not.toBeNull();
      expect(element.querySelector('#around-title')!.textContent).toContain('Médina');
      const request = nearbyRequest();
      expect(request.request.params.get('latitude')).toBe('31.627');
      expect(request.request.params.get('longitude')).toBe('-7.99');
      expect(request.request.params.get('types')).toBe('ACCOMMODATION');
      expect(currentPosition).toHaveBeenCalledTimes(1);
      request.flush(response({ places: [] }));
      await settle();

      element.querySelector<HTMLButtonElement>('.around-close')!.click();
      await settle();
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(aroundButtons()[2]);
      element.remove();
    });

    const RABAT: NearbyResponse = response({
      places: [
        place({ type: 'DESTINATION', id: 431, name: 'Rabat', category: 'CITY', latitude: 34.021111, longitude: -6.841389, distanceMeters: 50 }),
        place({ type: 'RESTAURANT', id: 65, name: 'Dar Naji', latitude: 34.02183, longitude: -6.84193, distanceMeters: 90 }),
        place({ type: 'ACCOMMODATION', id: 79, name: 'Riad Kalaa', category: 'RIAD', distanceMeters: 700 }),
        place({ type: 'ACTIVITY', id: 10, name: 'Musée Mohammed VI', category: 'MUSEUM', distanceMeters: 1000 }),
        place({ type: 'ACTIVITY', id: 6, name: 'Kasbah des Oudayas', category: 'CULTURAL_SITE', latitude: 34.03166, longitude: -6.83585, distanceMeters: 1200 }),
        place({ type: 'ACTIVITY', id: 8, name: 'Tour Hassan', category: 'MONUMENT', latitude: 34.02414, longitude: -6.82279, distanceMeters: 1700 }),
        place({ type: 'DESTINATION', id: 8, name: 'Site archéologique', category: 'HISTORICAL_SITE', latitude: 34.006, longitude: -6.82, distanceMeters: 2500 }),
        place({ type: 'ACTIVITY', id: 30, name: 'Balade en bateau', category: 'EXCURSION', distanceMeters: 2600 }),
        place({ type: 'EVENT', id: 13, name: 'Festival', category: 'FESTIVAL', startDate: '2026-12-20', endDate: '2026-12-24', distanceMeters: 3000 }),
        place({ type: 'ACTIVITY', id: 9, name: 'Mausolée sans GPS', category: 'MONUMENT', latitude: Number.NaN, longitude: -6.82, distanceMeters: 3100 }),
      ],
    });
    const itemNamed = (name: string) => listItems().find((li) => li.querySelector('a')!.textContent!.trim() === name)!;

    it('offers the button on every card, whatever its type and category', async () => {
      await explore(RABAT);
      for (const li of listItems()) {
        const name = li.querySelector('a')!.textContent!.trim();
        expect(li.querySelector('.nearby-around')?.getAttribute('aria-label'), name).toBe(`Réserver à proximité de ${name}`);
      }
      expect(aroundButtons()).toHaveLength(10);
    });

    /** One card of each of the six kinds, with distinct coordinates. */
    const KINDS: readonly (readonly [string, NearbyPlace])[] = [
      ['destination', place({ type: 'DESTINATION', id: 431, name: 'Rabat', category: 'CITY', latitude: 34.021111, longitude: -6.841389 })],
      ['monument', place({ type: 'ACTIVITY', id: 8, name: 'Tour Hassan', category: 'MONUMENT', latitude: 34.02414, longitude: -6.82279 })],
      ['hébergement', place({ type: 'ACCOMMODATION', id: 79, name: 'Riad Kalaa', category: 'RIAD', latitude: 34.027902, longitude: -6.83747 })],
      ['restaurant', place({ type: 'RESTAURANT', id: 65, name: 'Dar Naji', cuisine: 'Marocaine', latitude: 34.02183, longitude: -6.84193 })],
      ['activité', place({ type: 'ACTIVITY', id: 3, name: 'Balade en quad', category: 'ADVENTURE', latitude: 31.365, longitude: -8.25 })],
      ['événement', place({ type: 'EVENT', id: 13, name: 'Festival', category: 'FESTIVAL', latitude: 34.0301, longitude: -6.8312, startDate: '2026-12-20', endDate: '2026-12-24' })],
    ];

    it.each(KINDS)('%s: the button opens the panel on its coordinates, four categories, itself excluded', async (_kind, selected) => {
      await explore(response({ places: KINDS.map(([, p], i) => ({ ...p, distanceMeters: i * 100 })) }));
      const card = listItems().find((li) => li.querySelector('a')!.textContent!.trim() === selected.name)!;
      const buttons = [...card.querySelectorAll('button')].map((b) => b.textContent!.trim());
      expect(buttons).toEqual(['Voir sur la carte', 'Réserver à proximité']);

      card.querySelector<HTMLButtonElement>('.nearby-around')!.click();
      await settle();
      expect(element.querySelector('#around-title')!.textContent).toContain(selected.name);
      expect([...element.querySelectorAll('[role="tab"]')].map((t) => t.textContent!.trim())).toEqual([
        'Hébergements',
        'Restaurants',
        'Activités',
        'Événements',
      ]);
      expect(currentPosition).toHaveBeenCalledTimes(1);

      // Every category of the panel is searched around this card's own coordinates, and never lists the card itself.
      const tabs: readonly [string, NearbyPlace['type']][] = [
        ['ACCOMMODATION', 'ACCOMMODATION'],
        ['RESTAURANT', 'RESTAURANT'],
        ['ACTIVITY', 'ACTIVITY'],
        ['EVENT', 'EVENT'],
      ];
      for (const [tabType, placeType] of tabs) {
        if (tabType !== 'ACCOMMODATION') {
          element.querySelector<HTMLButtonElement>(`#around-tab-${tabType}`)!.click();
          await settle();
        }
        const request = nearbyRequest();
        expect(request.request.params.get('types')).toBe(tabType);
        expect(Number(request.request.params.get('latitude'))).toBe(selected.latitude);
        expect(Number(request.request.params.get('longitude'))).toBe(selected.longitude);
        const neighbour = place({ type: placeType, id: 999, name: `Voisin ${tabType}`, latitude: selected.latitude + 0.001, longitude: selected.longitude });
        request.flush(response({ places: [{ ...selected, distanceMeters: 0 }, neighbour] }));
        await settle();
        const names = [...element.querySelectorAll('.around-result .around-name')].map((a) => a.textContent!.trim());
        // Same type: excluded as itself; other type: not in this category. Only the neighbour remains.
        expect(names, tabType).toEqual([`Voisin ${tabType}`]);
      }
    });

    it('searches around the coordinates of the clicked monument', async () => {
      await explore(RABAT);
      itemNamed('Tour Hassan').querySelector<HTMLButtonElement>('.nearby-around')!.click();
      await settle();

      expect(element.querySelector('#around-title')!.textContent).toContain('Tour Hassan');
      const request = nearbyRequest();
      expect(request.request.params.get('latitude')).toBe('34.02414');
      expect(request.request.params.get('longitude')).toBe('-6.82279');
      request.flush(response({ places: [] }));
      await settle();
      element.querySelector<HTMLButtonElement>('.around-close')!.click();
      await settle();

      itemNamed('Rabat').querySelector<HTMLButtonElement>('.nearby-around')!.click();
      await settle();
      const city = nearbyRequest();
      expect(city.request.params.get('latitude')).toBe('34.021111');
      expect(city.request.params.get('longitude')).toBe('-6.841389');
      city.flush(response({ places: [] }));
      await settle();
    });

    it('gives the focus back to the right button when a destination and a monument share an id', async () => {
      await explore(RABAT);
      document.body.appendChild(element);
      itemNamed('Site archéologique').querySelector<HTMLButtonElement>('.nearby-around')!.click();
      await settle();
      nearbyRequest().flush(response({ places: [] }));
      await settle();
      element.querySelector<HTMLButtonElement>('.around-close')!.click();
      await settle();
      expect(document.activeElement).toBe(itemNamed('Site archéologique').querySelector('.nearby-around'));
      element.remove();
    });

    it('explains missing or invalid coordinates instead of opening the panel', async () => {
      await explore(RABAT);
      const card = itemNamed('Mausolée sans GPS');
      expect(card.querySelector('.nearby-around-error')).toBeNull();
      card.querySelector<HTMLButtonElement>('.nearby-around')!.click();
      await settle();

      http.expectNone((req) => req.url === NEARBY_URL);
      expect(dialog()).toBeNull();
      const message = card.querySelector('.nearby-around-error')!;
      expect(message.getAttribute('role')).toBe('alert');
      expect(message.textContent).toContain('Les coordonnées GPS de « Mausolée sans GPS » sont absentes ou invalides');

      // A valid landmark still opens the panel, and the message goes away.
      itemNamed('Kasbah des Oudayas').querySelector<HTMLButtonElement>('.nearby-around')!.click();
      await settle();
      expect(element.querySelector('.nearby-around-error')).toBeNull();
      nearbyRequest().flush(response({ places: [] }));
      await settle();
    });

    describe('on the real catalog (15 destinations, 57 activities)', () => {
      const catalog: NearbyPlace[] = [...CATALOG_DESTINATIONS, ...CATALOG_ACTIVITIES].map((p: CatalogPlace, i) =>
        place({ ...p, distanceMeters: i * 10 }),
      );
      const all = response({ places: catalog, limit: 50 });
      const cards = () => listItems();

      it('lists every place of the catalog', async () => {
        await explore(all);
        expect(cards()).toHaveLength(72);
        expect(CATALOG_ACTIVITIES).toHaveLength(57);
        expect(CATALOG_DESTINATIONS).toHaveLength(15);
      });

      it.each(
        [...CATALOG_DESTINATIONS, ...CATALOG_ACTIVITIES].map(
          (p) => [`${p.type === 'DESTINATION' ? 'destination' : 'activité'} ${p.category} · ${p.name}`, p] as const,
        ),
      )('%s', async (_label, expected) => {
        await explore(all);
        const card = cards().find((li) => {
          const link = li.querySelector('a')!;
          const path = expected.type === 'DESTINATION' ? '/destinations/' : '/catalog/activities/';
          return link.getAttribute('href') === path + expected.id;
        })!;
        expect(card, expected.name).toBeTruthy();
        const button = card.querySelector<HTMLButtonElement>('.nearby-around');
        expect(button, expected.name).not.toBeNull();
        expect(button!.getAttribute('aria-label')).toBe(`Réserver à proximité de ${expected.name}`);

        // The panel opens on this very place's coordinates.
        button!.click();
        await settle();
        expect(element.querySelector('#around-title')!.textContent).toContain(expected.name);
        const request = nearbyRequest();
        expect(Number(request.request.params.get('latitude'))).toBe(expected.latitude);
        expect(Number(request.request.params.get('longitude'))).toBe(expected.longitude);
        request.flush(response({ places: [] }));
        await settle();
      });

      it('offers the button on every activity category and on services too', async () => {
        const services = [
          place({ type: 'ACTIVITY', id: 901, name: 'Excursion', category: 'EXCURSION' }),
          place({ type: 'ACTIVITY', id: 902, name: 'Visite guidée', category: 'GUIDED_TOUR' }),
          place({ type: 'ACTIVITY', id: 903, name: 'Atelier', category: 'WORKSHOP' }),
          place({ type: 'ACTIVITY', id: 904, name: 'Hammam', category: 'WELLNESS' }),
          place({ type: 'ACTIVITY', id: 905, name: 'Quad', category: 'ADVENTURE' }),
          place({ type: 'ACTIVITY', id: 906, name: 'Autre', category: 'OTHER' }),
          place({ type: 'ACCOMMODATION', id: 907, name: 'Riad', category: 'RIAD' }),
          place({ type: 'RESTAURANT', id: 908, name: 'Restaurant' }),
          place({ type: 'EVENT', id: 909, name: 'Festival', category: 'FESTIVAL', startDate: '2026-12-20', endDate: '2026-12-24' }),
        ];
        await explore(response({ places: services }));
        expect(cards()).toHaveLength(9);
        expect(element.querySelectorAll('.nearby-around')).toHaveLength(9);
      });
    });
  });
});
