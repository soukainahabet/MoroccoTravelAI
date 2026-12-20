import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Accommodation } from '../../../../core/api/listing';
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

  it('switches to the fallback when the image fails to load', async () => {
    await render(accommodation(1, { imageUrl: 'https://images.example.org/riad.jpg' }));
    element.querySelector('img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();

    expect(element.querySelector('img')).toBeNull();
  });
});
