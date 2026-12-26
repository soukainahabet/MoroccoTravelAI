import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Media } from '../../../core/api/media';
import { failImage, loadImages } from '../../../shared/images/image.testing';
import { resizedImageUrl } from '../../../shared/images/image-url';
import { ListingTeaser } from '../../destinations/destination-detail/listing-teaser';
import { PhotoCredit } from '../../destinations/photo-credits';
import { CatalogCard } from './catalog-card';
import { activity, restaurant } from './catalog.testing';
import { ListingGallery, ListingHero } from './listing-detail-ui';
import { LISTING_PHOTO_CREDITS } from './listing-photo-credits';

const credit = LISTING_PHOTO_CREDITS.find((c) => c.author === 'RACHID BAYA')!; // Café Hafa, CC0
const bySa = LISTING_PHOTO_CREDITS.find((c) => c.license.startsWith('CC BY-SA'))!;
const UNKNOWN = 'https://example.org/sans-licence.jpg';
/** The only listing photo stored as a Commons original (no thumbnail to resize). */
const original = LISTING_PHOTO_CREDITS.find((c) => !c.imageUrl.includes('/thumb/'))!;

/** Author linking to the source page, licence linking to its text, both in a new tab. */
function expectCredit(line: HTMLElement | null, expected: PhotoCredit): void {
  expect(line).not.toBeNull();
  const links = [...line!.querySelectorAll<HTMLAnchorElement>('a')];
  expect(links.map((a) => a.getAttribute('href'))).toEqual([
    expected.sourceUrl,
    expected.licenseUrl,
  ]);
  expect(links.every((a) => a.target === '_blank' && a.rel === 'noopener noreferrer')).toBe(true);
  expect(line!.textContent).toContain(expected.author);
  expect(line!.textContent).toContain(expected.license);
}

const media = (id: number, url: string, caption: string | null = null): Media => ({
  id,
  mediaType: 'IMAGE',
  url,
  caption,
  position: id,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
});

describe('photo credits on listing views', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  describe('CatalogCard', () => {
    @Component({
      imports: [CatalogCard],
      template: `<mt-catalog-card
        [listing]="listing()"
        [link]="['/catalog/restaurants', 3]"
        badge="Restaurant"
      />`,
    })
    class Host {
      readonly listing = signal(restaurant(3, { imageUrl: credit.imageUrl }));
    }
    let fixture: ComponentFixture<Host>;
    let element: HTMLElement;

    beforeEach(async () => {
      fixture = TestBed.createComponent(Host);
      element = fixture.nativeElement;
      await fixture.whenStable();
    });

    it('requests the 500 px variant, and credits the photo only once it is displayed', async () => {
      const img = element.querySelector('img')!;
      expect(img.getAttribute('src')).toBe(resizedImageUrl(credit.imageUrl, 500));
      expect(img.getAttribute('src')).toContain('/500px-');
      expect(element.querySelector('mt-photo-credit')).toBeNull();

      img.dispatchEvent(new Event('error'));
      await fixture.whenStable();
      expect(element.querySelector('mt-photo-credit')).toBeNull();
      expect(element.querySelector('.image-fallback')).toBeNull();
    });

    it('falls back on the stored 1280 px photo after three failures of the 500 px one, and credits it', async () => {
      const img = element.querySelector('img')!;
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        img.dispatchEvent(new Event('error'));
        vi.advanceTimersByTime(2000);
        img.dispatchEvent(new Event('error'));
        vi.advanceTimersByTime(8000);
        img.dispatchEvent(new Event('error'));
      } finally {
        vi.useRealTimers();
      }
      await fixture.whenStable();

      expect(element.querySelector('img')).toBe(img);
      expect(img.getAttribute('src')).toBe(credit.imageUrl);
      expect(img.getAttribute('src')).toContain('/1280px-');
      expect(element.querySelector('.image-fallback')).toBeNull();
      expect(element.querySelector('mt-photo-credit')).toBeNull();

      img.dispatchEvent(new Event('load'));
      await fixture.whenStable();
      expect(img.alt).toBe(credit.description);
      expectCredit(element.querySelector('mt-photo-credit'), credit);
    });

    it('shows the zellige only when the stored photo fails too', async () => {
      const img = element.querySelector('img')!;
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        img.dispatchEvent(new Event('error'));
        vi.advanceTimersByTime(2000);
        img.dispatchEvent(new Event('error'));
        vi.advanceTimersByTime(8000);
        img.dispatchEvent(new Event('error'));
      } finally {
        vi.useRealTimers();
      }
      await fixture.whenStable();
      expect(element.querySelector('.image-fallback')).toBeNull();

      img.dispatchEvent(new Event('error'));
      await fixture.whenStable();
      expect(element.querySelector('img')).toBeNull();
      expect(element.querySelector('.image-fallback')).toBeTruthy();
      expect(element.querySelector('mt-photo-credit')).toBeNull();
    });

    it('displays a Flickr photo at its stored URL, unchanged, and credits it once loaded', async () => {
      const flickr = LISTING_PHOTO_CREDITS.find((c) => c.sourceUrl.startsWith('https://www.flickr.com/'))!;
      fixture.componentInstance.listing.set(restaurant(3, { imageUrl: flickr.imageUrl }));
      await fixture.whenStable();
      const img = element.querySelector('img')!;
      expect(img.getAttribute('src')).toBe(flickr.imageUrl);
      expect(img.alt).toBe(flickr.description);
      expect(element.querySelector('mt-photo-credit')).toBeNull();

      loadImages(element);
      await fixture.whenStable();
      expectCredit(element.querySelector('mt-photo-credit'), flickr);
      expect(element.querySelector('mt-photo-credit')?.textContent).toContain('CC BY 2.0');
    });

    it('keeps a Commons original unchanged and still credits it', async () => {
      fixture.componentInstance.listing.set(restaurant(3, { imageUrl: original.imageUrl }));
      await fixture.whenStable();
      expect(element.querySelector('img')?.getAttribute('src')).toBe(original.imageUrl);
      loadImages(element);
      await fixture.whenStable();
      expectCredit(element.querySelector('mt-photo-credit'), original);
    });

    it('credits a reused photo above the stretched link and describes it', async () => {
      loadImages(element);
      await fixture.whenStable();
      expect(element.querySelector('img')?.alt).toBe(credit.description);
      const line = element.querySelector<HTMLElement>('mt-photo-credit');
      expectCredit(line, credit);
      expect(line!.classList).toContain('z-10');
      // The card keeps its link to the detail page
      expect(element.querySelector('h3 a')?.getAttribute('href')).toBe('/catalog/restaurants/3');
    });

    it('credits nothing for an unknown photo, the zellige pattern or a failed image', async () => {
      fixture.componentInstance.listing.set(restaurant(3, { imageUrl: UNKNOWN }));
      await fixture.whenStable();
      loadImages(element);
      await fixture.whenStable();
      expect(element.querySelector('img')?.alt).toBe('');
      expect(element.querySelector('mt-photo-credit')).toBeNull();

      fixture.componentInstance.listing.set(restaurant(3, { imageUrl: null }));
      await fixture.whenStable();
      expect(element.querySelector('.bg-zellige')).toBeTruthy();
      expect(element.querySelector('mt-photo-credit')).toBeNull();

      fixture.componentInstance.listing.set(restaurant(3, { imageUrl: bySa.imageUrl }));
      await fixture.whenStable();
      failImage(element.querySelector('img')!);
      await fixture.whenStable();
      expect(element.querySelector('img')).toBeNull();
      expect(element.querySelector('.image-fallback')).toBeTruthy();
      expect(element.querySelector('mt-photo-credit')).toBeNull();
    });
  });

  describe('ListingHero', () => {
    let fixture: ComponentFixture<ListingHero>;
    let element: HTMLElement;

    const render = async (imageUrl: string | null) => {
      fixture.componentRef.setInput('imageUrl', imageUrl);
      await fixture.whenStable();
    };

    beforeEach(() => {
      fixture = TestBed.createComponent(ListingHero);
      fixture.componentRef.setInput('sectionLabel', 'Activités');
      fixture.componentRef.setInput('sectionLink', '/catalog/activities');
      fixture.componentRef.setInput('name', 'Visite');
      fixture.componentRef.setInput('badge', 'Monument');
      fixture.componentRef.setInput('destination', activity(1).destination);
      element = fixture.nativeElement;
    });

    it('credits and describes a reused photo, kept at 1280 px, once displayed', async () => {
      await render(bySa.imageUrl);
      const img = element.querySelector('img')!;
      expect(img.getAttribute('src')).toBe(bySa.imageUrl);
      expect(img.alt).toBe(bySa.description);
      expect(element.querySelector('mt-photo-credit')).toBeNull();

      loadImages(element);
      await fixture.whenStable();
      expectCredit(element.querySelector('mt-photo-credit'), bySa);
    });

    it('shows the zellige only after three failures, without credit', async () => {
      await render(bySa.imageUrl);
      failImage(element.querySelector('img')!);
      await fixture.whenStable();
      expect(element.querySelector('img')).toBeNull();
      expect(element.querySelector('mt-zellige-placeholder.bg-zellige')).toBeTruthy();
      expect(element.querySelector('mt-photo-credit')).toBeNull();
    });

    it('credits nothing for an unknown photo or without photo', async () => {
      await render(UNKNOWN);
      expect(element.querySelector('img')?.alt).toBe('');
      expect(element.querySelector('mt-photo-credit')).toBeNull();
      await render(null);
      expect(element.querySelector('mt-photo-credit')).toBeNull();
    });
  });

  describe('ListingGallery', () => {
    it('credits only the known photos and keeps an existing caption as alt text', async () => {
      const fixture = TestBed.createComponent(ListingGallery);
      fixture.componentRef.setInput('photos', [
        media(1, bySa.imageUrl),
        media(2, UNKNOWN),
        media(3, credit.imageUrl, 'Terrasse'),
      ]);
      fixture.componentRef.setInput('videos', []);
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      const items = [...element.querySelectorAll('li')];

      expect(items.map((li) => li.querySelector('img')?.alt)).toEqual([
        bySa.description,
        '',
        'Terrasse',
      ]);
      // First, large photo at 1280 px; the others at 500 px
      expect(items[0].querySelector('img')?.getAttribute('src')).toBe(bySa.imageUrl);
      expect(items[2].querySelector('img')?.getAttribute('src')).toBe(resizedImageUrl(credit.imageUrl, 500));
      expect(element.querySelector('mt-photo-credit')).toBeNull();

      loadImages([items[0].querySelector('img')!, items[1].querySelector('img')!]);
      await fixture.whenStable();
      expectCredit(items[0].querySelector('mt-photo-credit'), bySa);
      expect(items[1].querySelector('mt-photo-credit')).toBeNull();
      expect(items[2].querySelector('mt-photo-credit')).toBeNull(); // not displayed yet

      failImage(items[2].querySelector('img')!);
      await fixture.whenStable();
      expect(items[2].querySelector('img')).toBeNull();
      expect(items[2].querySelector('.bg-zellige')).toBeTruthy();
      expect(items[2].querySelector('mt-photo-credit')).toBeNull();
      expect(items[2].querySelector('figcaption')?.textContent).toContain('Terrasse');
      expectCredit(items[0].querySelector('mt-photo-credit'), bySa);
    });
  });

  describe('ListingTeaser', () => {
    let fixture: ComponentFixture<ListingTeaser>;
    let element: HTMLElement;

    beforeEach(() => {
      fixture = TestBed.createComponent(ListingTeaser);
      fixture.componentRef.setInput('name', 'Café Hafa');
      fixture.componentRef.setInput('kind', 'Restaurant');
      fixture.componentRef.setInput('link', ['/catalog/restaurants', 3]);
      element = fixture.nativeElement;
    });

    it('credits a reused photo above the stretched link', async () => {
      fixture.componentRef.setInput('imageUrl', credit.imageUrl);
      await fixture.whenStable();
      expect(element.querySelector('img')?.getAttribute('src')).toContain('/500px-');
      expect(element.querySelector('img')?.alt).toBe(credit.description);
      loadImages(element);
      await fixture.whenStable();
      const line = element.querySelector<HTMLElement>('mt-photo-credit');
      expectCredit(line, credit);
      expect(line!.classList).toContain('z-10');
    });

    it('credits nothing for an unknown photo or once it failed to load', async () => {
      fixture.componentRef.setInput('imageUrl', UNKNOWN);
      await fixture.whenStable();
      loadImages(element);
      await fixture.whenStable();
      expect(element.querySelector('mt-photo-credit')).toBeNull();

      fixture.componentRef.setInput('imageUrl', credit.imageUrl);
      await fixture.whenStable();
      failImage(element.querySelector('img')!);
      await fixture.whenStable();
      expect(element.querySelector('img')).toBeNull();
      expect(element.querySelector('.bg-zellige')).toBeTruthy();
      expect(element.querySelector('mt-photo-credit')).toBeNull();
    });
  });
});
