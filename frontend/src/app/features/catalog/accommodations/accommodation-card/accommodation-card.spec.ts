import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Accommodation } from '../../../../core/api/listing';
import { failImage, loadImages } from '../../../../shared/images/image.testing';
import { LISTING_PHOTO_CREDITS } from '../../shared/listing-photo-credits';
import { accommodation } from '../accommodation.testing';
import { AccommodationCard } from './accommodation-card';

describe('AccommodationCard', () => {
  let fixture: ComponentFixture<AccommodationCard>;
  let element: HTMLElement;

  const render = async (value: Accommodation) => {
    fixture.componentRef.setInput('accommodation', value);
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(AccommodationCard);
    element = fixture.nativeElement;
  });

  it('links the name to the detail page and the destination to its page', async () => {
    await render(accommodation(12));

    expect(element.querySelector('h3 a')?.getAttribute('href')).toBe('/catalog/accommodations/12');
    expect(element.querySelector('p a')?.getAttribute('href')).toBe('/destinations/4');
    expect(element.textContent).toContain('Riad');
  });

  it('shows stars (with an accessible label) and the price per night when known', async () => {
    await render(accommodation(1, { starRating: 4, pricePerNight: 1250 }));

    expect(element.querySelector('.sr-only')?.textContent).toBe('4 étoiles');
    expect(element.querySelectorAll('p svg')).toHaveLength(4);
    expect(element.textContent?.replace(/\s+/g, ' ')).toContain('dès 1 250 MAD / nuit');
  });

  it('leaves out unknown stars and price, and uses the fallback without a valid image', async () => {
    await render(accommodation(1, { imageUrl: 'javascript:alert(1)' }));

    expect(element.textContent).not.toContain('étoile');
    expect(element.textContent).not.toContain('/ nuit');
    expect(element.querySelector('img')).toBeNull();
    expect(element.querySelector('.image-fallback')).toBeTruthy();
  });

  it('switches to the fallback only after three failures of the image', async () => {
    await render(accommodation(1, { imageUrl: 'https://images.example.org/riad.jpg' }));
    element.querySelector('img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(element.querySelector('img')).toBeTruthy();
    expect(element.querySelector('.image-fallback')).toBeNull();

    await render(accommodation(2, { imageUrl: 'https://images.example.org/dar.jpg' }));
    failImage(element.querySelector('img')!);
    await fixture.whenStable();
    expect(element.querySelector('img')).toBeNull();
    expect(element.querySelector('.image-fallback')).toBeTruthy();
  });

  it('credits a reused photo above the stretched link, and nothing for an unknown one', async () => {
    const credit = LISTING_PHOTO_CREDITS[0];
    await render(accommodation(1, { imageUrl: credit.imageUrl }));
    expect(element.querySelector('img')?.alt).toBe(credit.description);
    expect(element.querySelector('mt-photo-credit')).toBeNull();
    loadImages(element);
    await fixture.whenStable();
    const line = element.querySelector<HTMLElement>('mt-photo-credit')!;
    expect(line.classList).toContain('z-10');
    expect([...line.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([credit.sourceUrl, credit.licenseUrl]);

    await render(accommodation(1, { imageUrl: 'https://images.example.org/riad.jpg' }));
    loadImages(element);
    await fixture.whenStable();
    expect(element.querySelector('img')?.alt).toBe('');
    expect(element.querySelector('mt-photo-credit')).toBeNull();
  });
});
