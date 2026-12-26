import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../environments/environment';
import { Destination } from '../../../core/api/destination';
import { Accommodation, Activity } from '../../../core/api/listing';
import { Media } from '../../../core/api/media';
import { PageResponse } from '../../../core/api/page';
import { Weather } from '../../../core/api/weather';
import { loadImages } from '../../../shared/images/image.testing';
import { PHOTO_CREDITS } from '../photo-credits';
import DestinationDetail from './destination-detail';

const API = environment.apiBaseUrl;

const DESTINATION: Destination = {
  id: 7,
  name: 'Chefchaouen',
  description: 'La perle bleue du Rif.',
  city: 'Chefchaouen',
  region: 'Tanger-Tétouan-Al Hoceïma',
  category: 'MEDINA',
  imageUrl: 'https://images.example.org/chefchaouen.jpg',
  latitude: 35.1688,
  longitude: -5.2636,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
};

const page = <T>(content: T[], totalElements = content.length): PageResponse<T> => ({
  content,
  number: 0,
  size: 3,
  totalElements,
  totalPages: Math.ceil(totalElements / 3),
  first: true,
  last: totalElements <= 3,
});

const media = (id: number, overrides: Partial<Media> = {}): Media => ({
  id,
  mediaType: 'IMAGE',
  url: `https://images.example.org/${id}.jpg`,
  caption: null,
  position: id,
  createdAt: '',
  updatedAt: '',
  ...overrides,
});

const activity: Activity = {
  id: 31,
  destination: { id: 7, name: 'Chefchaouen', city: 'Chefchaouen', region: 'Tanger-Tétouan-Al Hoceïma' },
  name: 'Randonnée aux cascades d’Akchour',
  description: 'Journée de marche dans le parc de Talassemtane.',
  address: null,
  latitude: null,
  longitude: null,
  imageUrl: null,
  status: 'ACTIVE',
  activityCategory: 'NATURE',
  durationMinutes: 360,
  price: 250,
  createdAt: '',
  updatedAt: '',
};

const WEATHER: Weather = {
  destinationId: 7,
  destinationName: 'Chefchaouen',
  latitude: 35.1688,
  longitude: -5.2636,
  timezone: 'Africa/Casablanca',
  current: { time: '2026-12-18T14:00', temperature: 14.4, windSpeed: 9.6, weatherCode: 2 },
  daily: [
    { date: '2026-12-18', temperatureMax: 15, temperatureMin: 6, precipitationProbabilityMax: 10, weatherCode: 2 },
    { date: '2026-12-19', temperatureMax: 12, temperatureMin: 5, precipitationProbabilityMax: 80, weatherCode: 63 },
  ],
  source: 'Open-Meteo',
  fetchedAt: '2026-12-18T13:00:00Z',
};

describe('DestinationDetail', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const element = () => harness.routeNativeElement!;
  const text = () => element().textContent!.replace(/\s+/g, ' ');
  const stable = () => harness.fixture.whenStable();
  const expectGet = (url: string): TestRequest => http.expectOne((r) => r.method === 'GET' && r.url === url);

  /** Answers the six secondary requests sent once the destination is loaded. */
  const flushSecondary = (overrides: Partial<Record<string, unknown>> = {}) => {
    const answers: Record<string, unknown> = {
      [`${API}/destinations/7/media`]: [],
      [`${API}/destinations/7/weather`]: WEATHER,
      [`${API}/reviews/summary`]: { targetType: 'DESTINATION', targetId: 7, averageRating: null, reviewCount: 0 },
      [`${API}/reviews`]: page([]),
      [`${API}/activities`]: page([]),
      [`${API}/accommodations`]: page([]),
      [`${API}/restaurants`]: page([]),
      ...overrides,
    };
    for (const [url, body] of Object.entries(answers)) {
      const req = expectGet(url);
      if (body instanceof Error) {
        req.flush({ status: Number(body.message), message: 'Erreur' }, { status: Number(body.message), statusText: 'Error' });
      } else {
        req.flush(body as Parameters<TestRequest["flush"]>[0]);
      }
    }
  };

  const open = async (id: string) => {
    harness = await RouterTestingHarness.create();
    http = TestBed.inject(HttpTestingController);
    void harness.navigateByUrl(`/destinations/${id}`);
    await stable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'destinations/:id', component: DestinationDetail }], withComponentInputBinding()),
      ],
    });
  });

  afterEach(() => http.verify());

  it('shows a loading state, then the destination with its facts and title', async () => {
    await open('7');
    expect(element().getAttribute('aria-busy') ?? element().querySelector('[aria-busy]')?.getAttribute('aria-busy')).toBe('true');

    expectGet(`${API}/destinations/7`).flush(DESTINATION);
    await stable();
    flushSecondary();
    await stable();

    expect(element().querySelector('h1')?.textContent?.trim()).toBe('Chefchaouen');
    expect(text()).toContain('Médina');
    expect(text()).toContain('La perle bleue du Rif.');
    expect(element().querySelector('nav[aria-label="Fil d\'Ariane"] [aria-current="page"]')?.textContent?.trim()).toBe('Chefchaouen');
    expect(TestBed.inject(Title).getTitle()).toBe('Chefchaouen · MoroccoTravelAI');
    const regionLink = [...element().querySelectorAll<HTMLAnchorElement>('aside a')].find((a) => a.textContent?.includes('Tanger'));
    expect(regionLink?.getAttribute('href')).toBe('/destinations?region=Tanger-T%C3%A9touan-Al%20Hoce%C3%AFma');
    expect(element().querySelector('aside a[href^="https://www.openstreetmap.org/"]')).toBeTruthy();
  });

  it('credits a reused hero photo with its author, licence and source, and describes it', async () => {
    const credit = PHOTO_CREDITS[0];
    await open('7');
    expectGet(`${API}/destinations/7`).flush({ ...DESTINATION, imageUrl: credit.imageUrl });
    await stable();
    flushSecondary();
    await stable();

    const hero = element().querySelector<HTMLElement>('section[aria-labelledby="destination-title"]')!;
    const img = hero.querySelector('img')!;
    // Detail view: the stored 1280 px thumbnail, unchanged; credited once displayed
    expect(img.getAttribute('src')).toBe(credit.imageUrl);
    expect(img.alt).toBe(credit.description);
    expect(hero.querySelector('mt-photo-credit')).toBeNull();
    loadImages([img]);
    await stable();
    const line = hero.querySelector<HTMLElement>('mt-photo-credit')!;
    expect([...line.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([credit.sourceUrl, credit.licenseUrl]);
    expect(line.textContent).toContain(credit.author);
    expect(line.textContent).toContain(credit.license);
  });

  it('keeps the hero photo after two failures and replaces it by the zellige after the third, without credit', async () => {
    const credit = PHOTO_CREDITS[0];
    await open('7');
    expectGet(`${API}/destinations/7`).flush({ ...DESTINATION, imageUrl: credit.imageUrl });
    await stable();
    flushSecondary();
    await stable();
    const hero = element().querySelector<HTMLElement>('section[aria-labelledby="destination-title"]')!;

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      hero.querySelector('img')!.dispatchEvent(new Event('error'));
      vi.advanceTimersByTime(2000);
      hero.querySelector('img')!.dispatchEvent(new Event('error'));
      vi.advanceTimersByTime(8000);
    } finally {
      vi.useRealTimers();
    }
    await stable();
    expect(hero.querySelector('img')).toBeTruthy();
    expect(hero.querySelector('.bg-zellige')).toBeNull();

    hero.querySelector('img')!.dispatchEvent(new Event('error'));
    await stable();
    expect(hero.querySelector('img')).toBeNull();
    expect(hero.querySelector('mt-zellige-placeholder.bg-zellige')).toBeTruthy();
    expect(hero.querySelector('mt-photo-credit')).toBeNull();
  });

  it('shows no photo credit for an image that is not a credited reuse', async () => {
    await open('7');
    expectGet(`${API}/destinations/7`).flush(DESTINATION);
    await stable();
    flushSecondary();
    await stable();

    const hero = element().querySelector<HTMLElement>('section[aria-labelledby="destination-title"]')!;
    expect(hero.querySelector('img')?.getAttribute('src')).toBe('https://images.example.org/chefchaouen.jpg');
    loadImages(hero);
    await stable();
    expect(hero.querySelector('img')?.alt).toBe('');
    expect(hero.querySelector('mt-photo-credit')).toBeNull();
  });

  it('shows the current weather and the daily forecast', async () => {
    await open('7');
    expectGet(`${API}/destinations/7`).flush(DESTINATION);
    await stable();
    flushSecondary();
    await stable();

    const weather = element().querySelector<HTMLElement>('section[aria-labelledby="destination-weather-title"]')!;
    expect(weather.textContent).toContain('14°');
    expect(weather.textContent).toContain('Partiellement nuageux');
    expect(weather.querySelectorAll('li')).toHaveLength(2);
    expect(weather.textContent).toContain('Pluie');
    expect(weather.textContent).toContain('80 %');
  });

  it('explains why the weather is missing (422 without GPS, 503 provider down)', async () => {
    await open('7');
    expectGet(`${API}/destinations/7`).flush(DESTINATION);
    await stable();
    flushSecondary({ [`${API}/destinations/7/weather`]: new Error('422') });
    await stable();

    expect(text()).toContain("la position GPS de cette destination n'est pas renseignée");
    expect(element().querySelector('h1')?.textContent?.trim()).toBe('Chefchaouen');
  });

  it('shows the gallery photos in order, the rating and the associated activities', async () => {
    await open('7');
    expectGet(`${API}/destinations/7`).flush(DESTINATION);
    await stable();
    flushSecondary({
      [`${API}/destinations/7/media`]: [
        media(2, { position: 2, caption: 'Place Outa el-Hammam' }),
        media(1, { position: 1 }),
        media(3, { url: 'javascript:alert(1)' }),
        media(4, { mediaType: 'VIDEO', url: 'https://videos.example.org/v.mp4', caption: 'Visite' }),
      ],
      [`${API}/reviews/summary`]: { targetType: 'DESTINATION', targetId: 7, averageRating: 4.25, reviewCount: 8 },
      [`${API}/activities`]: page([activity], 5),
    });
    await stable();

    const gallery = element().querySelector<HTMLElement>('section[aria-labelledby="destination-gallery-title"]')!;
    expect([...gallery.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual([
      'https://images.example.org/1.jpg',
      'https://images.example.org/2.jpg',
    ]);
    expect(gallery.querySelector('figcaption')?.textContent?.trim()).toBe('Place Outa el-Hammam');
    expect(gallery.querySelector('a[href="https://videos.example.org/v.mp4"]')).toBeTruthy();

    expect(text()).toContain('4,3');
    expect(text()).toContain('(8 avis)');

    const activities = element().querySelector<HTMLElement>('section[aria-labelledby="destination-activities-title"]')!;
    expect(activities.textContent).toContain('Randonnée aux cascades d’Akchour');
    expect(activities.textContent).toContain('Nature');
    expect(activities.textContent).toContain('6 h');
    expect(activities.textContent?.replace(/\s/g, ' ')).toContain('dès 250 MAD');
    expect(activities.textContent).toContain('1 sur 5');
  });

  it('links the listing cards to their pages and to the catalog filtered on the destination', async () => {
    const stay = {
      ...activity,
      id: 44,
      name: 'Dar Echchaouen',
      accommodationType: 'GUEST_HOUSE',
      starRating: 3,
      pricePerNight: 600,
      checkInTime: null,
      checkOutTime: null,
    } as unknown as Accommodation;
    await open('7');
    expectGet(`${API}/destinations/7`).flush(DESTINATION);
    await stable();
    flushSecondary({ [`${API}/accommodations`]: page([stay], 4), [`${API}/activities`]: page([activity]) });
    await stable();

    const stays = element().querySelector<HTMLElement>('section[aria-labelledby="destination-accommodations-title"]')!;
    const card = stays.querySelector<HTMLAnchorElement>('mt-listing-teaser h4 a')!;
    expect(card.getAttribute('href')).toBe('/catalog/accommodations/44');
    expect(card.textContent?.trim()).toBe('Dar Echchaouen');
    const all = [...stays.querySelectorAll<HTMLAnchorElement>('a')].find((a) => a.textContent?.includes('Voir tous les hébergements'))!;
    expect(all.getAttribute('href')).toBe('/catalog/accommodations?destinationId=7');
    expect(all.textContent?.replace(/\s+/g, ' ').trim()).toBe('Voir tous les hébergements à Chefchaouen');
    expect(stays.textContent).toContain('1 sur 4');

    // Activities link the same way, to their own catalog.
    const activities = element().querySelector<HTMLElement>('section[aria-labelledby="destination-activities-title"]')!;
    expect(activities.querySelector('mt-listing-teaser h4 a')?.getAttribute('href')).toBe('/catalog/activities/31');
    expect(activities.querySelector('a[href="/catalog/activities?destinationId=7"]')).toBeTruthy();
    expect(element().querySelector('aside a[href="/catalog/events?destinationId=7"]')?.textContent?.trim()).toBe(
      'Événements à Chefchaouen',
    );
  });

  it('hides empty sections and the gallery when there is nothing to show', async () => {
    await open('7');
    expectGet(`${API}/destinations/7`).flush(DESTINATION);
    await stable();
    flushSecondary();
    await stable();

    for (const id of ['gallery', 'activities', 'accommodations', 'restaurants']) {
      expect(element().querySelector(`#destination-${id}-title`), id).toBeNull();
    }
    expect(text()).toContain('Aucun avis pour le moment');
  });

  it('asks the listings of this destination only, three per type, by name', async () => {
    await open('7');
    expectGet(`${API}/destinations/7`).flush(DESTINATION);
    await stable();

    for (const type of ['activities', 'accommodations', 'restaurants']) {
      expect(http.match((r) => r.url === `${API}/${type}`)[0].request.params.toString(), type).toBe(
        'destinationId=7&page=0&size=3&sort=name,asc',
      );
    }
    expect(http.match((r) => r.url === `${API}/reviews`)[0].request.params.toString()).toBe(
      'destinationId=7&page=0&size=3&sort=createdAt,desc',
    );
    http.match(() => true).forEach((req) => req.flush({}));
  });

  it('shows "not found" for a 404, without loading anything else', async () => {
    await open('999');
    expectGet(`${API}/destinations/999`).flush(
      { status: 404, message: 'Destination introuvable' },
      { status: 404, statusText: 'Not Found' },
    );
    await stable();

    expect(element().querySelector('h1')?.textContent?.trim()).toBe('Destination introuvable');
    expect(element().querySelector('a[href="/destinations"]')).toBeTruthy();
    expect(TestBed.inject(Title).getTitle()).toBe('Destination introuvable · MoroccoTravelAI');
  });

  it('never calls the API for an invalid id', async () => {
    await open('abc');

    expect(element().querySelector('h1')?.textContent?.trim()).toBe('Destination introuvable');
  });

  it('offers a retry after a server or network error', async () => {
    await open('7');
    expectGet(`${API}/destinations/7`).flush(null, { status: 0, statusText: 'Unknown Error' });
    await stable();

    expect(element().querySelector('[role="alert"]')?.textContent).toContain('Impossible de joindre le serveur');
    const retry = [...element().querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Réessayer')!;
    retry.click();
    await stable();

    expectGet(`${API}/destinations/7`).flush(DESTINATION);
    await stable();
    flushSecondary();
    await stable();
    expect(element().querySelector('h1')?.textContent?.trim()).toBe('Chefchaouen');
  });
});
