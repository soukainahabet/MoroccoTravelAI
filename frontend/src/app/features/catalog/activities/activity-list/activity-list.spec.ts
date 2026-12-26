import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../../environments/environment';
import { page } from '../../accommodations/accommodation.testing';
import { activity } from '../../shared/catalog.testing';
import ActivityList from './activity-list';

describe('ActivityList', () => {
  it('sends the activity filters and shows category, duration and price', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'catalog/activities', component: ActivityList }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create('/catalog/activities?activityCategory=NATURE&maxPrice=300&sort=durationMinutes,asc');
    await harness.fixture.whenStable();
    http.expectOne((r) => r.url === `${environment.apiBaseUrl}/destinations`).flush(page([]));

    const req = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/activities`);
    expect(req.request.params.toString()).toBe('maxPrice=300&activityCategory=NATURE&page=0&size=12&sort=durationMinutes,asc');
    req.flush(page([activity(5, { activityCategory: 'NATURE', durationMinutes: 150, price: 250 })]));
    await harness.fixture.whenStable();

    const card = harness.routeNativeElement!.querySelector('mt-catalog-card')!;
    expect(card.querySelector('h3 a')?.getAttribute('href')).toBe('/catalog/activities/5');
    expect(card.textContent?.replace(/\s+/g, ' ')).toContain('Nature');
    expect(card.textContent).toContain('2 h 30');
    expect(card.textContent?.replace(/\s+/g, ' ')).toContain('dès 250 MAD');
    http.verify();
  });
});
