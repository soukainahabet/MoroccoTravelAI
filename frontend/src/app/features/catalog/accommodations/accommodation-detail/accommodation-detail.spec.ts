import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../../environments/environment';
import { Media } from '../../../../core/api/media';
import { Review } from '../../../../core/api/review';
import { failImage, loadImages } from '../../../../shared/images/image.testing';
import { resizedImageUrl } from '../../../../shared/images/image-url';
import { LISTING_PHOTO_CREDITS } from '../../shared/listing-photo-credits';
import { accommodation, page } from '../accommodation.testing';
import AccommodationDetail from './accommodation-detail';

const API = environment.apiBaseUrl;

const RIAD = accommodation(21, {
  name: 'Riad Mogador',
  description: 'Un riad face à l’océan.',
  address: '12 rue de la Skala, Essaouira',
  latitude: 31.5125,
  longitude: -9.77,
  imageUrl: 'https://images.example.org/riad.jpg',
  starRating: 4,
  pricePerNight: 950,
  checkInTime: '14:00:00',
  checkOutTime: '11:30:00',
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

const review = (id: number): Review => ({
  id,
  target: { type: 'ACCOMMODATION', id: 21, name: 'Riad Mogador', city: 'Essaouira', region: 'Marrakech-Safi', imageUrl: null, destinationId: 4, latitude: null, longitude: null, price: null, priceUnit: null },
  authorName: `Voyageur ${id}`,
  rating: 5,
  comment: 'Superbe terrasse.',
  status: 'VISIBLE',
  mine: false,
  createdAt: '2026-11-02T10:00:00Z',
  updatedAt: '2026-11-02T10:00:00Z',
} as Review);

describe('AccommodationDetail', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const element = () => harness.routeNativeElement!;
  const text = () => element().textContent!.replace(/\s+/g, ' ');
  const stable = () => harness.fixture.whenStable();
  const expectGet = (url: string): TestRequest => http.expectOne((r) => r.method === 'GET' && r.url === url);
  const h1 = () => element().querySelector('h1')?.textContent?.trim();

  /** Answers the three secondary requests sent once the accommodation is loaded. */
  const flushSecondary = (overrides: Record<string, unknown> = {}) => {
    const answers: Record<string, unknown> = {
      [`${API}/listings/21/media`]: [],
      [`${API}/reviews/summary`]: { targetType: 'ACCOMMODATION', targetId: 21, averageRating: null, reviewCount: 0 },
      [`${API}/reviews`]: page([]),
      ...overrides,
    };
    for (const [url, body] of Object.entries(answers)) {
      const req = expectGet(url);
      if (body instanceof Error) {
        req.flush({ message: 'Erreur' }, { status: Number(body.message), statusText: 'Error' });
      } else {
        req.flush(body as Parameters<TestRequest['flush']>[0]);
      }
    }
  };

  const open = async (id: string) => {
    harness = await RouterTestingHarness.create();
    http = TestBed.inject(HttpTestingController);
    void harness.navigateByUrl(`/catalog/accommodations/${id}`);
    await stable();
  };

  const openLoaded = async (overrides: Record<string, unknown> = {}) => {
    await open('21');
    expectGet(`${API}/accommodations/21`).flush(RIAD);
    await stable();
    flushSecondary(overrides);
    await stable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'catalog/accommodations/:id', component: AccommodationDetail }], withComponentInputBinding()),
      ],
    });
  });

  afterEach(() => http.verify());

  it('shows a loading state, then the accommodation with its title and breadcrumb', async () => {
    await open('21');
    expect(element().querySelector('[aria-busy="true"]')).toBeTruthy();

    expectGet(`${API}/accommodations/21`).flush(RIAD);
    await stable();
    flushSecondary();
    await stable();

    expect(h1()).toBe('Riad Mogador');
    expect(text()).toContain('Un riad face à l’océan.');
    expect(element().querySelector('nav[aria-label="Fil d\'Ariane"] a[href="/catalog/accommodations"]')).toBeTruthy();
    expect(TestBed.inject(Title).getTitle()).toBe('Riad Mogador · MoroccoTravelAI');
    expect(element().querySelector('img')?.getAttribute('src')).toBe('https://images.example.org/riad.jpg');
  });

  it('lists the practical facts from the API', async () => {
    await openLoaded();

    const facts = element().querySelector<HTMLElement>('section[aria-labelledby="accommodation-facts-title"]')!;
    const content = facts.textContent!.replace(/\s+/g, ' ');
    expect(content).toContain('dès 950 MAD / nuit');
    expect(content).toContain('Riad');
    expect(content).toContain('4 étoiles');
    expect(content).toContain('à partir de 14 h');
    expect(content).toContain('jusqu’à 11 h 30');
    expect(content).toContain('12 rue de la Skala, Essaouira');
    expect(facts.querySelector('a[href="/destinations/4"]')?.textContent?.trim()).toBe('Essaouira');
    expect(facts.querySelector('a[href^="https://www.openstreetmap.org/"]')).toBeTruthy();
    expect(element().querySelector('aside a[href="/catalog/accommodations?destinationId=4"]')?.textContent).toContain(
      'Autres hébergements à Essaouira',
    );
  });

  it('leaves out the facts the accommodation does not have', async () => {
    await open('21');
    expectGet(`${API}/accommodations/21`).flush(accommodation(21));
    await stable();
    flushSecondary();
    await stable();

    const content = element().querySelector('aside')!.textContent!;
    for (const missing of ['/ nuit', 'Classement', 'Arrivée', 'Départ', 'Adresse', 'OpenStreetMap']) {
      expect(content, missing).not.toContain(missing);
    }
    expect(element().querySelector('#accommodation-gallery-title')).toBeNull();
    expect(text()).toContain('Aucun avis pour le moment sur cet hébergement');
  });

  it('asks the media, rating and latest reviews of this listing', async () => {
    await open('21');
    expectGet(`${API}/accommodations/21`).flush(RIAD);
    await stable();

    expect(http.match((r) => r.url === `${API}/reviews/summary`)[0].request.params.toString()).toBe('listingId=21');
    expect(http.match((r) => r.url === `${API}/reviews`)[0].request.params.toString()).toBe(
      'listingId=21&page=0&size=3&sort=createdAt,desc',
    );
    http.match(() => true).forEach((req) => req.flush({}));
  });

  it('shows the gallery in order, the rating and the reviews', async () => {
    await openLoaded({
      [`${API}/listings/21/media`]: [media(2, { caption: 'La terrasse' }), media(1), media(3, { url: 'ftp://x/y.jpg' })],
      [`${API}/reviews/summary`]: { targetType: 'ACCOMMODATION', targetId: 21, averageRating: 4.75, reviewCount: 12 },
      [`${API}/reviews`]: page([{ ...review(1), sentiment: 'POSITIVE' }], 0, 12, 3),
    });

    const gallery = element().querySelector<HTMLElement>('section[aria-labelledby="accommodation-gallery-title"]')!;
    expect([...gallery.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual([
      'https://images.example.org/1.jpg',
      'https://images.example.org/2.jpg',
    ]);
    expect(gallery.querySelector('figcaption')?.textContent?.trim()).toBe('La terrasse');
    expect(text()).toContain('4,8');
    expect(text()).toContain('(12 avis)');
    expect(text()).toContain('Voyageur 1');
    expect(text()).toContain('1 avis les plus récents sur 12.');
    expect(text()).toContain('Sentiment estimé par l’IA : Positif');
  });

  it('credits the reused photos of the hero and the gallery, and only those', async () => {
    const [hero, photo] = LISTING_PHOTO_CREDITS;
    await open('21');
    expectGet(`${API}/accommodations/21`).flush({ ...RIAD, imageUrl: hero.imageUrl });
    await stable();
    flushSecondary({ [`${API}/listings/21/media`]: [media(1, { url: photo.imageUrl }), media(2)] });
    await stable();

    const heroSection = element().querySelector<HTMLElement>('section[aria-labelledby="accommodation-title"]')!;
    expect(heroSection.querySelector('img')?.alt).toBe(hero.description);
    expect(heroSection.querySelector('img')?.getAttribute('src')).toBe(resizedImageUrl(hero.imageUrl, 1280));
    expect(element().querySelector('mt-photo-credit')).toBeNull(); // nothing displayed yet
    loadImages(element());
    await stable();
    const heroLinks = [...heroSection.querySelectorAll('mt-photo-credit a')].map((a) => a.getAttribute('href'));
    expect(heroLinks).toEqual([hero.sourceUrl, hero.licenseUrl]);

    const items = [...element().querySelectorAll('section[aria-labelledby="accommodation-gallery-title"] li')];
    expect(items.map((li) => li.querySelector('img')?.alt)).toEqual([photo.description, '']);
    expect(items[0].querySelector('mt-photo-credit')?.textContent).toContain(photo.author);
    expect(items[1].querySelector('mt-photo-credit')).toBeNull();
  });

  it('replaces the hero and a gallery photo by the zellige only after three failures, without credit', async () => {
    const [hero, photo] = LISTING_PHOTO_CREDITS;
    await open('21');
    expectGet(`${API}/accommodations/21`).flush({ ...RIAD, imageUrl: hero.imageUrl });
    await stable();
    flushSecondary({ [`${API}/listings/21/media`]: [media(1, { url: photo.imageUrl }), media(2, { url: hero.imageUrl })] });
    await stable();

    const heroSection = element().querySelector<HTMLElement>('section[aria-labelledby="accommodation-title"]')!;
    const items = () => [...element().querySelectorAll('section[aria-labelledby="accommodation-gallery-title"] li')];
    expect(items()[1].querySelector('img')?.getAttribute('src')).toContain('/500px-');

    failImage(heroSection.querySelector('img')!);
    failImage(items()[0].querySelector('img')!);
    loadImages([items()[1].querySelector('img')!]);
    await stable();

    expect(heroSection.querySelector('img')).toBeNull();
    expect(heroSection.querySelector('mt-zellige-placeholder.bg-zellige')).toBeTruthy();
    expect(heroSection.querySelector('mt-photo-credit')).toBeNull();
    expect(items()[0].querySelector('img')).toBeNull();
    expect(items()[0].querySelector('.bg-zellige')).toBeTruthy();
    expect(items()[0].querySelector('mt-photo-credit')).toBeNull();
    // Same photo as the hero, but a separate image: given up in the hero only
    expect(items()[1].querySelector('mt-photo-credit')?.textContent).toContain(hero.author);
  });

  it('keeps the page when a secondary block fails', async () => {
    await openLoaded({ [`${API}/reviews`]: new Error('500'), [`${API}/listings/21/media`]: new Error('500') });

    expect(h1()).toBe('Riad Mogador');
    expect(text()).toContain("Les avis n'ont pas pu être chargés.");
  });

  it('shows "not found" for a 404 (missing or inactive), without loading anything else', async () => {
    await open('999');
    expectGet(`${API}/accommodations/999`).flush({ message: 'Introuvable' }, { status: 404, statusText: 'Not Found' });
    await stable();

    expect(h1()).toBe('Hébergement introuvable');
    expect(element().querySelector('a[href="/catalog/accommodations"]')).toBeTruthy();
    expect(TestBed.inject(Title).getTitle()).toBe('Hébergement introuvable · MoroccoTravelAI');
  });

  it('never calls the API for an invalid id', async () => {
    await open('riad-7');

    expect(h1()).toBe('Hébergement introuvable');
  });

  it('offers a retry after a server or network error', async () => {
    await open('21');
    expectGet(`${API}/accommodations/21`).flush(null, { status: 0, statusText: 'Unknown Error' });
    await stable();

    expect(h1()).toBe('Hébergement indisponible');
    [...element().querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Réessayer')!.click();
    await stable();
    expectGet(`${API}/accommodations/21`).flush(RIAD);
    await stable();
    flushSecondary();
    await stable();
    expect(h1()).toBe('Riad Mogador');
  });
});
