import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../../environments/environment';
import { page } from '../../accommodations/accommodation.testing';
import { travelEvent } from '../../shared/catalog.testing';
import EventDetail from './event-detail';

const API = environment.apiBaseUrl;

describe('EventDetail', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const element = () => harness.routeNativeElement!;
  const text = () => element().textContent!.replace(/\s+/g, ' ');
  const stable = () => harness.fixture.whenStable();

  const openLoaded = async (item: unknown) => {
    harness = await RouterTestingHarness.create();
    http = TestBed.inject(HttpTestingController);
    void harness.navigateByUrl('/catalog/events/9');
    await stable();
    http.expectOne(`${API}/events/9`).flush(item as object);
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
        provideRouter([{ path: 'catalog/events/:id', component: EventDetail }], withComponentInputBinding()),
      ],
    });
  });

  afterEach(() => http.verify());

  it('shows the dates, the start time, the status and a free price', async () => {
    await openLoaded(travelEvent(9, { name: 'Festival Gnaoua', startDate: '2099-06-20', endDate: '2099-06-23', startTime: '19:00:00', price: 0 }));

    expect(element().querySelector('h1')?.textContent?.trim()).toBe('Festival Gnaoua');
    const aside = element().querySelector('aside')!.textContent!.replace(/\s+/g, ' ');
    expect(aside).toContain('À venir');
    expect(aside).toContain('Du 20 juin au 23 juin 2099'.toLowerCase().slice(1));
    expect(aside).toContain('À partir de 19 h');
    expect(aside).toContain('Gratuit');
    expect(element().querySelector('aside a[href="/catalog/events?eventCategory=FESTIVAL"]')).toBeTruthy();
  });

  it('marks a past event as finished and omits an unknown price', async () => {
    await openLoaded(travelEvent(9, { startDate: '2001-05-01', endDate: '2001-05-01' }));

    const aside = element().querySelector('aside')!.textContent!.replace(/\s+/g, ' ');
    expect(aside).toContain('Terminé');
    expect(aside).toContain('le 1 mai 2001');
    expect(aside).not.toContain('Tarif');
  });
});
