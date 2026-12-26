import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import Home from './home';
import { EXPERIENCES, PHOTO_CREDITS, POPULAR_DESTINATIONS } from './home.data';

describe('Home', () => {
  let fixture: ComponentFixture<Home>;
  let element: HTMLElement;

  const section = (titleId: string) => element.querySelector<HTMLElement>(`section[aria-labelledby="${titleId}"]`)!;
  const destinationNames = () =>
    [...section('home-destinations-title').querySelectorAll('h3 a')].map((a) => a.textContent?.trim());
  const status = () => element.querySelector('#home-results-status')!.textContent!.replace(/\s+/g, ' ').trim();
  const search = async (text: string) => {
    const input = element.querySelector<HTMLInputElement>('#hero-search-name')!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const clickButton = async (container: HTMLElement, label: string) => {
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
    expect(button, label).toBeTruthy();
    button!.click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    fixture = TestBed.createComponent(Home);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('has a single h1 and a labelled section for each part of the page', () => {
    expect(element.querySelectorAll('h1').length).toBe(1);
    for (const id of ['hero', 'dashboard', 'destinations', 'categories', 'experiences', 'benefits', 'cta']) {
      expect(element.querySelector(`#home-${id}-title`), id).toBeTruthy();
      expect(section(`home-${id}-title`), id).toBeTruthy();
    }
  });

  it('loads the hero image eagerly with a responsive srcset and descriptive alt', () => {
    const hero = section('home-hero-title').querySelector('img')!;

    expect(hero.getAttribute('fetchpriority')).toBe('high');
    expect(hero.getAttribute('loading')).toBeNull();
    expect(hero.getAttribute('srcset')).toContain('960w');
    expect(hero.alt).toContain('Aït-Ben-Haddou');
  });

  it('lists the eight popular destinations, linked to the destinations search', () => {
    const links = [...section('home-destinations-title').querySelectorAll<HTMLAnchorElement>('h3 a')];

    expect(destinationNames()).toEqual(POPULAR_DESTINATIONS.map((d) => d.name));
    expect(links).toHaveLength(8);
    expect(links[0].getAttribute('href')).toBe('/destinations?city=Marrakech');
    expect(links[2].getAttribute('href')).toBe('/destinations?city=F%C3%A8s');
    expect(links[7].getAttribute('href')).toBe('/destinations?name=Toubkal');
    expect(status()).toBe('');
  });

  it('features the first destination and widens the last one, only when nothing is filtered', async () => {
    const cards = () => [...section('home-destinations-title').querySelectorAll<HTMLLIElement>('#home-destinations-results > li')];

    expect([...cards()[0].classList]).toEqual(expect.arrayContaining(['sm:col-span-2', 'lg:row-span-2', 'lg:min-h-[34rem]']));
    expect(cards()[7].classList).toContain('sm:col-span-2');
    expect(cards()[7].classList).not.toContain('lg:row-span-2');
    expect(cards().slice(1, 7).every((li) => !li.classList.contains('sm:col-span-2'))).toBe(true);

    await search('medina');
    expect(cards().every((li) => !li.classList.contains('sm:col-span-2'))).toBe(true);
  });

  it('filters the displayed destinations as the user types, ignoring accents', async () => {
    await search('fes');

    expect(destinationNames()).toEqual(['Fès']);
    expect(status()).toContain('1 destination sur 8 pour « fes »');
  });

  it('shows an empty state with a reset and a search in the full catalogue', async () => {
    await search('zzz');

    expect(destinationNames()).toEqual([]);
    expect(element.textContent).toContain('Aucune destination de cette sélection ne correspond.');
    const catalogue = [...element.querySelectorAll<HTMLAnchorElement>('a')].find((a) =>
      a.textContent?.includes('dans tout le catalogue'),
    );
    expect(catalogue?.getAttribute('href')).toBe('/destinations?name=zzz');

    await clickButton(section('home-destinations-title'), 'Voir toutes les destinations populaires');
    expect(destinationNames()).toHaveLength(8);
    expect((element.querySelector('#hero-search-name') as HTMLInputElement).value).toBe('');
  });

  it('filters by theme with pressed-state chips', async () => {
    const destinations = section('home-destinations-title');
    await clickButton(destinations, 'Plages');

    expect(destinationNames()).toEqual(['Essaouira', 'Agadir']);
    const pressed = [...destinations.querySelectorAll('.chip[aria-pressed="true"]')].map((c) => c.textContent?.trim());
    expect(pressed).toEqual(['Plages']);
    expect(status()).toContain('2 destinations sur 8 · Plages');

    await clickButton(destinations, 'Toutes');
    expect(destinationNames()).toHaveLength(8);
  });

  it('offers the Culture, Nature, Aventure and Plages categories, each showing its destinations', async () => {
    const categories = section('home-categories-title');
    const labels = [...categories.querySelectorAll('h3 button')].map((b) => b.textContent?.trim());
    expect(labels).toEqual(['Culture', 'Nature', 'Aventure', 'Plages']);
    expect(categories.textContent).toContain('5 destinations');

    await search('fes');
    await clickButton(categories, 'Nature');

    expect(destinationNames()).toEqual(['Chefchaouen', 'Merzouga', 'Toubkal']);
    expect((element.querySelector('#hero-search-name') as HTMLInputElement).value).toBe('');
    expect((element.querySelector('#hero-search-theme') as HTMLSelectElement).value).toBe('nature');
  });

  it('applies a hero suggestion', async () => {
    await clickButton(section('home-hero-title'), 'Dunes');

    expect(destinationNames()).toEqual(['Merzouga']);
  });

  it('links the experiences to the destination where they are lived', () => {
    const links = [...section('home-experiences-title').querySelectorAll<HTMLAnchorElement>('a')];

    expect(links.map((a) => a.textContent?.trim())).toEqual(EXPERIENCES.map((e) => `À vivre à ${e.place}`));
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/destinations?city=Merzouga',
      '/destinations?city=Essaouira',
      '/destinations?city=Marrakech',
      '/destinations?name=Toubkal',
    ]);
  });

  it('only links to routes that exist, with parameters accepted by GET /api/destinations/search', () => {
    const accepted = new Set(['name', 'city', 'region', 'category']);
    // Editorial links only: the dashboard's links are checked by home-dashboard.spec.ts.
    const internal = [...element.querySelectorAll<HTMLAnchorElement>('a[href^="/"]')].filter(
      (a) => !a.closest('mt-home-dashboard'),
    );

    expect(internal.length).toBeGreaterThan(0);
    for (const link of internal) {
      const url = new URL(link.href, 'http://localhost');
      expect(url.pathname, link.getAttribute('href')!).toBe('/destinations');
      for (const key of url.searchParams.keys()) {
        expect(accepted.has(key), `${key} in ${link.getAttribute('href')}`).toBe(true);
      }
    }
  });

  it('lazy-loads card images and keeps them decorative', () => {
    const cardImages = [...element.querySelectorAll<HTMLImageElement>('section:not([aria-labelledby="home-hero-title"]) img')];

    expect(cardImages).toHaveLength(12);
    for (const img of cardImages) {
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.getAttribute('alt')).toBe('');
    }
  });

  it('credits every photo with author, licence and source', () => {
    expect(element.querySelectorAll('details li')).toHaveLength(PHOTO_CREDITS.length);
    expect(PHOTO_CREDITS).toHaveLength(13);
    for (const credit of PHOTO_CREDITS) {
      expect(element.querySelector(`details a[href="${credit.sourceUrl}"]`), credit.subject).toBeTruthy();
    }
  });

  it('uses each of the 13 credited photos on the page', () => {
    const sources = new Set(
      [...element.querySelectorAll<HTMLImageElement>('img')].flatMap((img) => [
        img.getAttribute('src')!,
        ...(img.getAttribute('srcset') ?? '').split(',').map((s) => s.trim().split(' ')[0]),
      ]),
    );
    const photos = [...sources].filter((s) => s && s !== 'images/home/hero-960.webp');
    expect(photos).toHaveLength(13);
  });

  it('ends with a call to plan the trip', async () => {
    const cta = section('home-cta-title');
    const link = cta.querySelector<HTMLAnchorElement>('a')!;

    expect([link.textContent?.trim(), link.getAttribute('href')]).toEqual(['Planifier mon voyage', '/destinations']);
    await clickButton(cta, 'Revoir les destinations populaires');
  });
});
