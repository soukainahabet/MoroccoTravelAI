import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../../environments/environment';
import { page } from '../../accommodations/accommodation.testing';
import { activity } from '../../shared/catalog.testing';
import ActivityDetail from './activity-detail';

const API = environment.apiBaseUrl;

describe('ActivityDetail', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const element = () => harness.routeNativeElement!;
  const text = () => element().textContent!.replace(/\s+/g, ' ');
  const stable = () => harness.fixture.whenStable();

  const openLoaded = async (item: unknown) => {
    harness = await RouterTestingHarness.create();
    http = TestBed.inject(HttpTestingController);
    void harness.navigateByUrl('/catalog/activities/9');
    await stable();
    http.expectOne(`${API}/activities/9`).flush(item as object);
    await stable();
    http.expectOne(`${API}/listings/9/media`).flush([]);
    http.expectOne((r) => r.url === `${API}/reviews/summary`).flush({ reviewCount: 0, averageRating: null });
    http.expectOne((r) => r.url === `${API}/reviews`).flush(page([]));
    await stable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'catalog/activities/:id', component: ActivityDetail }], withComponentInputBinding()),
      ],
    });
  });

  afterEach(() => http.verify());

  it('shows the activity with its category, duration and price', async () => {
    await openLoaded(activity(9, { name: 'Quad à Agafay', activityCategory: 'ADVENTURE', durationMinutes: 120, price: 600 }));

    expect(element().querySelector('h1')?.textContent?.trim()).toBe('Quad à Agafay');
    expect(TestBed.inject(Title).getTitle()).toBe('Quad à Agafay · MoroccoTravelAI');
    expect(text()).toContain('Aventure');
    expect(text()).toContain('2 h');
    expect(text()).toContain('dès 600 MAD');
    expect(element().querySelector('aside a[href="/catalog/activities?activityCategory=ADVENTURE"]')).toBeTruthy();
    expect(element().querySelector('aside a[href="/catalog/activities?destinationId=4"]')?.textContent).toContain('Autres activités à Essaouira');
  });

  it('leaves out the unknown duration and price', async () => {
    await openLoaded(activity(9));

    const aside = element().querySelector('aside')!.textContent!;
    expect(aside).not.toContain('Durée');
    expect(aside).not.toContain('dès');
  });
});
