import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { MAIN_NAV, TRAVEL_NAV } from '../navigation';
import { Footer } from './footer';

describe('Footer', () => {
  let element: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Footer);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('links the explore and travel sections', () => {
    const hrefs = [...element.querySelectorAll<HTMLAnchorElement>('nav a')].map((a) => a.getAttribute('href'));

    expect(hrefs).toEqual([...MAIN_NAV, ...TRAVEL_NAV].map((item) => item.path));
  });

  it('shows the current year and the Open-Meteo attribution', () => {
    expect(element.textContent).toContain(`© ${new Date().getFullYear()} MoroccoTravelAI`);
    expect(element.querySelector('a[href="https://open-meteo.com/"]')?.getAttribute('rel')).toBe('noopener');
  });
});
