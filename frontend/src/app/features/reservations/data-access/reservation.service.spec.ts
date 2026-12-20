import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { reservation } from '../reservation.testing';
import { ReservationService } from './reservation.service';

describe('ReservationService', () => {
  let service: ReservationService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/reservations`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ReservationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends a reservation request', () => {
    let created: unknown;
    const body = { listingId: 5, startDate: '2027-03-12', endDate: '2027-03-14', guests: 2, message: null };
    service.create(body).subscribe((r) => (created = r));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    req.flush(reservation(40));
    expect(created).toEqual(reservation(40));
  });

  it('lists the requests, with or without a status filter', () => {
    service.list(null, { page: 0, size: 10, sort: 'createdAt,desc' }).subscribe();
    service.list('CONFIRMED', { page: 2, size: 10 }).subscribe();

    const [all, confirmed] = http.match((r) => r.url === base);
    expect(all.request.params.toString()).toBe('page=0&size=10&sort=createdAt,desc');
    expect(confirmed.request.params.toString()).toBe('status=CONFIRMED&page=2&size=10');
    all.flush({});
    confirmed.flush({});
  });

  it('reads and cancels one request', () => {
    service.get(40).subscribe();
    service.cancel(40).subscribe();

    http.expectOne({ method: 'GET', url: `${base}/40` }).flush(reservation(40));
    const cancel = http.expectOne({ method: 'POST', url: `${base}/40/cancel` });
    expect(cancel.request.body).toBeNull();
    cancel.flush(reservation(40, { status: 'CANCELLED' }));
  });
});
