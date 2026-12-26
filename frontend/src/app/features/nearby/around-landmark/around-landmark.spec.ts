import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { NearbyPlace, NearbyPlaceType, NearbyResponse } from '../../../core/api/nearby';
import { authResponse } from '../../../core/auth/auth.testing';
import { AuthService } from '../../../core/auth/auth.service';
import { addDays } from '../../reservations/reservation-rules';
import { reservation } from '../../reservations/reservation.testing';
import { moroccoToday } from '../../catalog/shared/catalog-format';
import { distanceBetween } from '../nearby-page/nearby-format';
import { AroundLandmark } from './around-landmark';

const API = environment.apiBaseUrl;
const NEARBY_URL = `${API}/nearby`;
const RESERVATIONS_URL = `${API}/reservations`;

/** Koutoubia-like landmark: exact coordinates, not rounded. */
const LANDMARK: NearbyPlace = place({
  type: 'DESTINATION',
  id: 7,
  name: 'Koutoubia',
  category: 'HISTORICAL_SITE',
  latitude: 31.62375,
  longitude: -7.99355,
  distanceMeters: 640,
});

function place(overrides: Partial<NearbyPlace>): NearbyPlace {
  return {
    type: 'ACCOMMODATION',
    id: 1,
    name: 'Lieu',
    category: null,
    cuisine: null,
    city: 'Marrakech',
    region: 'Marrakech-Safi',
    latitude: 31.624,
    longitude: -7.994,
    distanceMeters: 0,
    imageUrl: null,
    startDate: null,
    endDate: null,
    price: null,
    ...overrides,
  };
}

function response(places: NearbyPlace[], overrides: Partial<NearbyResponse> = {}): NearbyResponse {
  return { latitude: 31.624, longitude: -7.994, radiusKm: 3, limit: 50, truncated: false, places, ...overrides };
}

const RIAD_FAR = place({ id: 11, name: 'Riad lointain', category: 'RIAD', latitude: 31.6380, longitude: -7.9936, price: 850 });
const HOTEL_NEAR = place({
  id: 12,
  name: 'Hôtel voisin',
  category: 'HOTEL',
  latitude: 31.6245,
  longitude: -7.9940,
  imageUrl: 'https://example.com/hotel.jpg',
});
/** Beyond the 2 km radius from the landmark, although the server (rounded origin, radius + 1 km) returned it. */
const BEYOND = place({ id: 13, name: 'Trop loin', latitude: 31.6450, longitude: -7.9936 });
const NO_GPS = place({ id: 14, name: 'Sans coordonnées', latitude: Number.NaN, longitude: -7.99 });

async function signIn(http: HttpTestingController): Promise<void> {
  const done = firstValueFrom(TestBed.inject(AuthService).login({ email: 'a', password: 'b' }));
  http.expectOne(`${API}/auth/login`).flush(authResponse());
  await done;
}

describe('AroundLandmark', () => {
  let fixture: ComponentFixture<AroundLandmark>;
  let element: HTMLElement;
  let http: HttpTestingController;
  let closed: number;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await fixture.whenStable();
  };
  const open = async () => {
    fixture = TestBed.createComponent(AroundLandmark);
    fixture.componentRef.setInput('landmark', LANDMARK);
    closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    element = fixture.nativeElement;
    document.body.appendChild(element);
    await settle();
  };
  const text = () => element.textContent!.replace(/\s+/g, ' ');
  const nearby = (): TestRequest => http.expectOne((req) => req.url === NEARBY_URL);
  const answer = async (places: NearbyPlace[], overrides: Partial<NearbyResponse> = {}) => {
    nearby().flush(response(places, overrides));
    await settle();
  };
  const tab = (type: NearbyPlaceType) => element.querySelector<HTMLButtonElement>(`#around-tab-${type}`)!;
  const results = () => [...element.querySelectorAll<HTMLElement>('.around-result')];
  const names = () => results().map((li) => li.querySelector('.around-name')!.textContent!.trim());
  const selectTab = async (type: NearbyPlaceType) => {
    tab(type).click();
    await settle();
  };

  afterEach(() => element?.remove());

  it('opens as a dialog focused on itself and searches accommodations around the landmark coordinates', async () => {
    await open();

    const dialog = element.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(element.querySelector('#around-title')!.textContent).toContain('Koutoubia');
    expect(document.activeElement).toBe(dialog);
    expect(tab('ACCOMMODATION').getAttribute('aria-selected')).toBe('true');
    expect(element.querySelector('[role="status"]')!.textContent).toContain('Recherche des hébergements autour de Koutoubia');

    const request = nearby();
    // The landmark's own coordinates (the user's position is never used here).
    expect(request.request.params.get('latitude')).toBe('31.62375');
    expect(request.request.params.get('longitude')).toBe('-7.99355');
    expect(request.request.params.get('types')).toBe('ACCOMMODATION');
    expect(request.request.params.get('radiusKm')).toBe('3');
    expect(request.request.params.get('limit')).toBe('50');
    request.flush(response([]));
    await settle();
  });

  it('sorts by the distance from the landmark, drops duplicates, places without GPS and places beyond the radius', async () => {
    await open();
    await answer([RIAD_FAR, BEYOND, HOTEL_NEAR, NO_GPS, RIAD_FAR]);

    expect(names()).toEqual(['Hôtel voisin', 'Riad lointain']);
    const [near, far] = results();
    const nearMeters = Math.round(distanceBetween(LANDMARK, HOTEL_NEAR));
    expect(near.querySelector('.around-distance')!.textContent).toContain(`${Math.round(nearMeters / 10) * 10} m`);
    expect(far.querySelector('.around-distance')!.textContent).toContain('1,6 km');
    expect(text()).toContain('2 résultats à moins de 2 km, du plus proche au plus éloigné.');

    // Price only when known, never invented.
    expect(far.querySelector('.around-price')!.textContent).toContain('dès 850 MAD / nuit');
    expect(near.querySelector('.around-price')!.textContent).toContain('Prix non communiqué');
    // Photo when there is one, the zellige placeholder otherwise.
    expect(near.querySelector('img')).not.toBeNull();
    expect(far.querySelector('img')).toBeNull();
    expect(far.querySelector('mt-zellige-placeholder')).not.toBeNull();
    // Detail page of each result.
    expect(near.querySelector('.around-details')!.getAttribute('href')).toBe('/catalog/accommodations/12');
    expect(far.querySelector('.around-name')!.getAttribute('href')).toBe('/catalog/accommodations/11');
  });

  it('offers the four categories, each loaded once with its own type', async () => {
    await open();
    await answer([HOTEL_NEAR]);

    const labels = [...element.querySelectorAll('[role="tab"]')].map((t) => t.textContent!.trim());
    expect(labels).toEqual(['Hébergements', 'Restaurants', 'Activités', 'Événements']);

    await selectTab('RESTAURANT');
    expect(tab('RESTAURANT').getAttribute('aria-selected')).toBe('true');
    expect(tab('ACCOMMODATION').getAttribute('aria-selected')).toBe('false');
    let request = nearby();
    expect(request.request.params.get('types')).toBe('RESTAURANT');
    request.flush(response([place({ type: 'RESTAURANT', id: 20, name: 'Dar Cherifa', cuisine: 'Marocaine', price: 120 })]));
    await settle();
    expect(names()).toEqual(['Dar Cherifa']);
    expect(text()).toContain('Marocaine · Marrakech');
    expect(text()).toContain('120 MAD / pers. en moyenne');
    expect(results()[0].querySelector('.around-details')!.getAttribute('href')).toBe('/catalog/restaurants/20');

    await selectTab('ACTIVITY');
    request = nearby();
    expect(request.request.params.get('types')).toBe('ACTIVITY');
    request.flush(response([place({ type: 'ACTIVITY', id: 30, name: 'Balade en calèche', category: 'EXCURSION', price: 200 })]));
    await settle();
    expect(text()).toContain('200 MAD / pers.');

    await selectTab('EVENT');
    request = nearby();
    expect(request.request.params.get('types')).toBe('EVENT');
    request.flush(
      response([
        place({ type: 'EVENT', id: 40, name: 'Festival', category: 'FESTIVAL', startDate: '2027-01-10', endDate: '2027-01-12' }),
      ]),
    );
    await settle();
    expect(text()).toContain('du 10 janv. au 12 janvier 2027');
    expect(results()[0].querySelector('.around-details')!.getAttribute('href')).toBe('/catalog/events/40');

    // Back to a category already loaded: no new request.
    await selectTab('ACCOMMODATION');
    http.expectNone((req) => req.url === NEARBY_URL);
    expect(names()).toEqual(['Hôtel voisin']);
  });

  it('moves between the tabs with the arrow keys', async () => {
    await open();
    await answer([]);

    tab('ACCOMMODATION').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await settle();
    expect(tab('EVENT').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab('EVENT'));
    expect(nearby().request.params.get('types')).toBe('EVENT');
  });

  it('explains an empty category and suggests a larger radius, then searches again with it', async () => {
    await open();
    await answer([BEYOND]);

    expect(results()).toHaveLength(0);
    expect(element.querySelector('.around-empty')!.textContent).toContain(
      'Aucun élément publié dans la catégorie « Hébergements » à moins de 2 km de Koutoubia',
    );
    expect(text()).toContain('Essayez un rayon plus grand.');

    const select = element.querySelector<HTMLSelectElement>('#around-radius')!;
    select.value = '5';
    select.dispatchEvent(new Event('change'));
    await settle();
    const request = nearby();
    expect(request.request.params.get('radiusKm')).toBe('6');
    request.flush(response([BEYOND]));
    await settle();
    expect(names()).toEqual(['Trop loin']);
  });

  it('shows an understandable message on API errors, with a retry when it can help', async () => {
    await open();
    nearby().flush({ status: 500, message: 'Erreur interne' }, { status: 500, statusText: 'Server Error' });
    await settle();
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    const retry = element.querySelector<HTMLButtonElement>('.around-retry')!;
    expect(retry).not.toBeNull();

    retry.click();
    await settle();
    nearby().error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    await settle();
    expect(element.querySelector('[role="alert"]')!.textContent).toContain('Le serveur est injoignable');

    element.querySelector<HTMLButtonElement>('.around-retry')!.click();
    await settle();
    nearby().flush(
      { status: 400, message: 'Exploration à proximité disponible uniquement pour une position au Maroc' },
      { status: 400, statusText: 'Bad Request' },
    );
    await settle();
    expect(element.querySelector('[role="alert"]')!.textContent).toContain('uniquement pour une position au Maroc');
    expect(element.querySelector('.around-retry')).toBeNull();
  });

  it('asks a visitor to sign in before booking, and comes back to the detail page', async () => {
    await open();
    await answer([HOTEL_NEAR]);

    const book = results()[0].querySelector<HTMLButtonElement>('.around-book')!;
    expect(book.textContent).toContain('Réserver');
    expect(book.getAttribute('aria-expanded')).toBe('false');
    book.click();
    await settle();

    expect(book.getAttribute('aria-expanded')).toBe('true');
    const login = element.querySelector<HTMLAnchorElement>('mt-reservation-form a[href^="/auth/login"]')!;
    expect(login.textContent).toContain('Se connecter pour réserver');
    expect(login.getAttribute('href')).toContain(`returnUrl=${encodeURIComponent('/catalog/accommodations/12')}`);
    expect(element.querySelector('mt-reservation-form form')).toBeNull();
    http.expectNone((req) => req.url === RESERVATIONS_URL);
  });

  it('books an accommodation through the existing reservation request (POST /api/reservations)', async () => {
    await signIn(http);
    await open();
    await answer([HOTEL_NEAR]);

    results()[0].querySelector<HTMLButtonElement>('.around-book')!.click();
    await settle();
    const today = moroccoToday();
    const type = (selector: string, value: string) => {
      const input = element.querySelector<HTMLInputElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    type('#reservation-start', addDays(today, 10));
    type('#reservation-end', addDays(today, 12));
    element.querySelector<HTMLButtonElement>('mt-reservation-form button[type="submit"]')!.click();
    await settle();

    const request = http.expectOne({ method: 'POST', url: RESERVATIONS_URL });
    expect(request.request.body).toEqual({
      listingId: 12,
      startDate: addDays(today, 10),
      endDate: addDays(today, 12),
      guests: 2,
      message: null,
    });
    request.flush(reservation(90, { startDate: addDays(today, 10), endDate: addDays(today, 12) }));
    await settle();
    expect(element.querySelector('mt-reservation-form [role="status"]')!.textContent).toContain('Demande envoyée');
  });

  it('books an activity for a single date, and offers no online booking for restaurants and events', async () => {
    await signIn(http);
    await open();
    await answer([]);

    await selectTab('ACTIVITY');
    nearby().flush(response([place({ type: 'ACTIVITY', id: 30, name: 'Balade', category: 'EXCURSION' })]));
    await settle();
    results()[0].querySelector<HTMLButtonElement>('.around-book')!.click();
    await settle();
    expect(element.querySelector('#reservation-end')).toBeNull();
    const start = element.querySelector<HTMLInputElement>('#reservation-start')!;
    start.value = addDays(moroccoToday(), 3);
    start.dispatchEvent(new Event('input'));
    element.querySelector<HTMLButtonElement>('mt-reservation-form button[type="submit"]')!.click();
    await settle();
    const request = http.expectOne({ method: 'POST', url: RESERVATIONS_URL });
    expect(request.request.body).toMatchObject({ listingId: 30, endDate: null });
    request.flush(
      { status: 409, message: 'Vous avez déjà une demande en cours pour ce service à cette date' },
      { status: 409, statusText: 'Conflict' },
    );
    await settle();
    expect(element.querySelector('mt-reservation-form [role="alert"]')!.textContent).toContain('déjà une demande en cours');

    await selectTab('RESTAURANT');
    nearby().flush(response([place({ type: 'RESTAURANT', id: 20, name: 'Dar Cherifa' })]));
    await settle();
    expect(results()[0].querySelector('.around-book')).toBeNull();
    expect(results()[0].querySelector('.around-not-reservable')!.textContent).toContain('non proposée pour les restaurants');

    await selectTab('EVENT');
    nearby().flush(response([place({ type: 'EVENT', id: 40, name: 'Festival', startDate: '2027-01-10', endDate: '2027-01-12' })]));
    await settle();
    expect(results()[0].querySelector('.around-book')).toBeNull();
    expect(results()[0].querySelector('.around-not-reservable')!.textContent).toContain('non proposée pour les événements');
  });

  it('closes with the close button, the backdrop and the Escape key', async () => {
    await open();
    await answer([]);

    element.querySelector<HTMLButtonElement>('.around-close')!.click();
    element.querySelector<HTMLElement>('.around-backdrop')!.click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toBe(3);
  });

  it('ignores the answer of a previous radius', async () => {
    await open();
    const first = nearby();
    const select = element.querySelector<HTMLSelectElement>('#around-radius')!;
    select.value = '10';
    select.dispatchEvent(new Event('change'));
    await settle();
    const second = http.match((req) => req.url === NEARBY_URL);
    expect(second).toHaveLength(1);
    second[0].flush(response([HOTEL_NEAR]));
    first.flush(response([RIAD_FAR, HOTEL_NEAR]));
    await settle();
    expect(names()).toEqual(['Hôtel voisin']);
  });

  it('does not list a monument stored as an activity among the activities around itself', async () => {
    fixture = TestBed.createComponent(AroundLandmark);
    const tower = place({ type: 'ACTIVITY', id: 8, name: 'Tour Hassan', category: 'MONUMENT', latitude: 34.02414, longitude: -6.82279 });
    fixture.componentRef.setInput('landmark', tower);
    element = fixture.nativeElement;
    await settle();
    const first = nearby();
    expect(first.request.params.get('latitude')).toBe('34.02414');
    first.flush(response([]));
    await settle();

    await selectTab('ACTIVITY');
    nearby().flush(
      response([tower, place({ type: 'ACTIVITY', id: 9, name: 'Mausolée Mohammed V', category: 'MONUMENT', latitude: 34.02266, longitude: -6.82142 })]),
    );
    await settle();
    expect(names()).toEqual(['Mausolée Mohammed V']);
  });

  describe('contextual wording', () => {
    const SELECTED: readonly (readonly [string, NearbyPlace])[] = [
      ['une destination', place({ type: 'DESTINATION', id: 431, name: 'Rabat', category: 'CITY', latitude: 34.021111, longitude: -6.841389 })],
      ['un monument', place({ type: 'ACTIVITY', id: 8, name: 'Tour Hassan', category: 'MONUMENT', latitude: 34.02414, longitude: -6.82279 })],
      ['un hébergement', place({ type: 'ACCOMMODATION', id: 79, name: 'Riad Kalaa', category: 'RIAD', latitude: 34.027902, longitude: -6.83747 })],
      ['un restaurant', place({ type: 'RESTAURANT', id: 65, name: 'Dar Naji', latitude: 34.02183, longitude: -6.84193 })],
      ['une activité', place({ type: 'ACTIVITY', id: 3, name: 'Balade en quad', category: 'ADVENTURE', latitude: 31.365, longitude: -8.25 })],
      ['un événement', place({ type: 'EVENT', id: 13, name: 'Festival', category: 'FESTIVAL', latitude: 34.0301, longitude: -6.8312 })],
    ];
    const dialogText = () => element.querySelector('[role="dialog"]')!.textContent!.replace(/\s+/g, ' ');

    it.each(SELECTED)('opened from %s: "lieu sélectionné", never "monument"', async (_kind, selected) => {
      fixture = TestBed.createComponent(AroundLandmark);
      fixture.componentRef.setInput('landmark', selected);
      element = fixture.nativeElement;
      await settle();

      // Title and description.
      expect(element.querySelector('#around-title')!.textContent!.trim()).toBe(selected.name);
      expect(element.querySelector('#around-intro')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
        'Services publiés autour du lieu sélectionné, du plus proche au plus éloigné. Distances mesurées depuis le lieu sélectionné, pas depuis votre position.',
      );
      // Loading.
      expect(element.querySelector('.around-loading')!.textContent).toContain(`autour de ${selected.name}`);
      expect(dialogText()).not.toMatch(/monument/i);

      // Results: the distance label read by screen readers.
      const neighbour = place({ id: 500, name: 'Hôtel voisin', latitude: selected.latitude + 0.001, longitude: selected.longitude });
      nearby().flush(response([neighbour]));
      await settle();
      expect(element.querySelector('.around-distance .sr-only')!.textContent).toBe('Distance du lieu sélectionné : ');
      expect(dialogText()).not.toMatch(/monument/i);

      // Empty category.
      tab('RESTAURANT').click();
      await settle();
      nearby().flush(response([]));
      await settle();
      expect(element.querySelector('.around-empty')!.textContent!.replace(/\s+/g, ' ')).toContain(
        `à moins de 2 km de ${selected.name}`,
      );
      expect(dialogText()).not.toMatch(/monument/i);

      // Error.
      tab('ACTIVITY').click();
      await settle();
      nearby().flush({ status: 500, message: 'Erreur interne' }, { status: 500, statusText: 'Server Error' });
      await settle();
      expect(element.querySelector('[role="alert"]')).not.toBeNull();
      expect(dialogText()).not.toMatch(/monument/i);
    });
  });
});
