import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../../environments/environment';
import { page } from '../../accommodations/accommodation.testing';
import { moroccoToday } from '../../shared/catalog-format';
import { travelEvent } from '../../shared/catalog.testing';
import EventList from './event-list';

const API = `${environment.apiBaseUrl}/events`;

describe('EventList', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const open = async (url: string) => {
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    http.expectOne((r) => r.url === `${environment.apiBaseUrl}/destinations`).flush(page([]));
    await harness.fixture.whenStable();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'catalog/events', component: EventList }]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  it('lists events by start date by default and sends the period', async () => {
    await open('/catalog/events?from=2027-06-01&to=2027-06-30&eventCategory=FESTIVAL');

    const req = http.expectOne((r) => r.url === API);
    expect(req.request.params.toString()).toBe('from=2027-06-01&to=2027-06-30&eventCategory=FESTIVAL&page=0&size=12&sort=startDate,asc');
    req.flush(
      page([
        travelEvent(1, { name: 'Festival Gnaoua', startDate: '2099-06-20', endDate: '2099-06-23', startTime: '20:30:00', price: 0 }),
        travelEvent(2, { startDate: '2001-01-01', endDate: '2001-01-02' }),
      ]),
    );
    await harness.fixture.whenStable();

    const [upcoming, past] = [...harness.routeNativeElement!.querySelectorAll('mt-catalog-card')].map((c) => c.textContent!.replace(/\s+/g, ' '));
    expect(upcoming).toContain('À venir');
    expect(upcoming).toContain('du 20 juin au 23 juin 2099');
    expect(upcoming).toContain('à 20 h 30');
    expect(upcoming).toContain('Tarif : Gratuit');
    expect(past).toContain('Terminé');
  });

  it('offers a shortcut to the upcoming and ongoing events', async () => {
    await open('/catalog/events?eventCategory=SPORT');
    http.expectOne((r) => r.url === API).flush(page([]));
    await harness.fixture.whenStable();

    const shortcut = [...harness.routeNativeElement!.querySelectorAll('a')].find((a) => a.textContent?.includes('À venir et en cours'))!;
    expect(shortcut.getAttribute('href')).toBe(`/catalog/events?eventCategory=SPORT&from=${moroccoToday()}`);
    shortcut.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe(`/catalog/events?eventCategory=SPORT&from=${moroccoToday()}`);
    expect(http.expectOne((r) => r.url === API).request.params.get('from')).toBe(moroccoToday());
  });
});
