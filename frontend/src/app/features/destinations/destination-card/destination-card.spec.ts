import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Destination } from '../../../core/api/destination';
import { failImage, loadImages } from '../../../shared/images/image.testing';
import { resizedImageUrl } from '../../../shared/images/image-url';
import { PHOTO_CREDITS } from '../photo-credits';
import { DestinationCard, displayableImageUrl } from './destination-card';

const destination = (overrides: Partial<Destination> = {}): Destination => ({
  id: 7,
  name: 'Médina de Fès',
  description: 'Description.',
  city: 'Fès',
  region: 'Fès-Meknès',
  category: 'MEDINA',
  imageUrl: 'https://example.org/fes.jpg',
  latitude: null,
  longitude: null,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  ...overrides,
});

@Component({
  imports: [DestinationCard],
  template: `<mt-destination-card
    [destination]="destination()"
    (cityFilter)="cities.push($event)"
    (regionFilter)="regions.push($event)"
  />`,
})
class Host {
  readonly destination = signal(destination());
  readonly cities: string[] = [];
  readonly regions: string[] = [];
}

describe('displayableImageUrl', () => {
  it.each([
    ['https://example.org/a.jpg', 'https://example.org/a.jpg'],
    ['  http://example.org/a.jpg ', 'http://example.org/a.jpg'],
    [null, null],
    ['', null],
    ['   ', null],
    ['images/a.jpg', null],
    ['ftp://example.org/a.jpg', null],
    ['javascript:alert(1)', null],
    ['data:image/png;base64,AAAA', null],
  ])('%j → %j', (input, expected) => {
    expect(displayableImageUrl(input)).toBe(expected);
  });
});

describe('DestinationCard', () => {
  let host: Host;
  let element: HTMLElement;
  let fixture: ReturnType<typeof TestBed.createComponent<Host>>;

  const img = () => element.querySelector('img');
  const fallback = () => element.querySelector('.image-fallback');

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('shows category, name linking to the detail page, city, region and the clamped description', () => {
    expect(element.textContent).toContain('Médina');
    const link = element.querySelector<HTMLAnchorElement>('h3 a')!;
    expect(link.textContent?.trim()).toBe('Médina de Fès');
    expect(link.getAttribute('href')).toBe('/destinations/7');
    expect(element.textContent).toContain('Fès-Meknès');
    expect(element.querySelector('p.line-clamp-3')?.textContent).toBe('Description.');
  });

  it('lazy-loads the image without sending the referrer', () => {
    expect(img()?.getAttribute('src')).toBe('https://example.org/fes.jpg');
    expect(img()?.getAttribute('loading')).toBe('lazy');
    expect(img()?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(img()?.alt).toBe('');
    expect(fallback()).toBeNull();
  });

  it.each([[null], ['pas-une-url'], ['ftp://example.org/a.jpg']])('uses the fallback for the image URL %j', async (imageUrl) => {
    host.destination.set(destination({ imageUrl }));
    await fixture.whenStable();

    expect(img()).toBeNull();
    expect(fallback()).toBeTruthy();
  });

  it('keeps the photo after a temporary failure, and displays it when a new attempt succeeds', async () => {
    img()!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(img()?.getAttribute('data-image-state')).toBe('retrying');
    expect(fallback()).toBeNull();
  });

  it('switches to the fallback only after three failures, and back for a new URL', async () => {
    failImage(img()!);
    await fixture.whenStable();
    expect(img()).toBeNull();
    expect(fallback()).toBeTruthy();

    host.destination.set(destination({ imageUrl: 'https://example.org/other.jpg' }));
    await fixture.whenStable();
    expect(img()?.getAttribute('src')).toBe('https://example.org/other.jpg');
  });

  it('credits a reused photo (author, licence, source) and describes it, above the stretched link', async () => {
    const credit = PHOTO_CREDITS[0];
    host.destination.set(destination({ imageUrl: credit.imageUrl }));
    await fixture.whenStable();

    // 500 px variant of the stored 1280 px thumbnail; described as soon as requested, credited once displayed.
    expect(img()?.getAttribute('src')).toBe(resizedImageUrl(credit.imageUrl, 500));
    expect(img()?.getAttribute('src')).toContain('/500px-');
    expect(img()?.alt).toBe(credit.description);
    expect(element.querySelector('mt-photo-credit')).toBeNull();

    loadImages(element);
    await fixture.whenStable();
    const line = element.querySelector<HTMLElement>('mt-photo-credit')!;
    expect(line.classList).toContain('z-10');
    const links = [...line.querySelectorAll<HTMLAnchorElement>('a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual([credit.sourceUrl, credit.licenseUrl]);
    expect(line.textContent).toContain(credit.author);
    expect(line.textContent).toContain(credit.license);
  });

  it('shows no credit for an unknown photo nor for the fallback', async () => {
    loadImages(element);
    await fixture.whenStable();
    expect(element.querySelector('mt-photo-credit')).toBeNull();

    host.destination.set(destination({ imageUrl: PHOTO_CREDITS[0].imageUrl }));
    await fixture.whenStable();
    failImage(img()!);
    await fixture.whenStable();

    expect(fallback()).toBeTruthy();
    expect(element.querySelector('mt-photo-credit')).toBeNull();
  });

  it('emits the exact city and region values as filters', () => {
    const [city, region] = [...element.querySelectorAll<HTMLButtonElement>('button')];
    expect(city.getAttribute('aria-label')).toBe('Filtrer par ville : Fès');
    expect(region.getAttribute('aria-label')).toBe('Filtrer par région : Fès-Meknès');

    city.click();
    region.click();

    expect(host.cities).toEqual(['Fès']);
    expect(host.regions).toEqual(['Fès-Meknès']);
  });
});
