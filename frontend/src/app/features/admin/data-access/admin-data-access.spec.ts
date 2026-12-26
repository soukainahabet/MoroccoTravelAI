import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { DestinationRequest, EventRequest } from '../../../core/api/admin';
import { page } from '../../catalog/accommodations/accommodation.testing';
import { AdminCatalogService, listingTypeOf } from './admin-catalog.service';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminDestinationService } from './admin-destination.service';
import { AdminMediaService } from './admin-media.service';
import { AdminReservationService } from './admin-reservation.service';
import { AdminReviewService } from './admin-review.service';
import { AdminUserService } from './admin-user.service';

const API = environment.apiBaseUrl;

describe('Admin data access', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('AdminDestinationService', () => {
    let service: AdminDestinationService;
    beforeEach(() => (service = TestBed.inject(AdminDestinationService)));

    const request: DestinationRequest = {
      name: 'Chefchaouen',
      description: 'La perle bleue',
      city: 'Chefchaouen',
      region: 'Tanger-Tétouan-Al Hoceïma',
      category: 'MEDINA',
      imageUrl: null,
      latitude: 35.17,
      longitude: -5.27,
    };

    it('lists all destinations, or searches by name and category', () => {
      service.list({}, { page: 0, size: 20, sort: 'name,asc' }).subscribe();
      expect(http.expectOne((r) => r.url === `${API}/destinations`).request.params.toString()).toBe('page=0&size=20&sort=name,asc');

      service.list({ name: '  chef ', category: 'MEDINA' }, { page: 1, size: 20 }).subscribe();
      const search = http.expectOne((r) => r.url === `${API}/destinations/search`);
      expect(search.request.params.toString()).toBe('name=chef&category=MEDINA&page=1&size=20');
      http.match(() => true).forEach((r) => r.flush(page([])));
    });

    it('creates, reads, updates and deletes a destination', () => {
      service.create(request).subscribe();
      const create = http.expectOne(`${API}/destinations`);
      expect(create.request.method).toBe('POST');
      expect(create.request.body).toEqual(request);
      create.flush({});

      service.get(4).subscribe();
      http.expectOne({ method: 'GET', url: `${API}/destinations/4` }).flush({});

      service.update(4, request).subscribe();
      const update = http.expectOne(`${API}/destinations/4`);
      expect(update.request.method).toBe('PUT');
      expect(update.request.body).toEqual(request);
      update.flush({});

      service.delete(4).subscribe();
      http.expectOne({ method: 'DELETE', url: `${API}/destinations/4` }).flush(null);
    });

    it('reads every page of destinations for the pickers', async () => {
      const options = firstValueFrom(service.options());
      const first = http.expectOne((r) => r.url === `${API}/destinations` && r.params.get('page') === '0');
      expect(first.request.params.toString()).toBe('page=0&size=100&sort=name,asc');
      first.flush({ ...page([{ id: 1 }], 0, 150, 100) });
      http.expectOne((r) => r.params.get('page') === '1').flush({ ...page([{ id: 2 }], 1, 150, 100) });
      expect((await options).map((d) => d.id)).toEqual([1, 2]);
    });
  });

  describe('AdminCatalogService', () => {
    let service: AdminCatalogService;
    beforeEach(() => (service = TestBed.inject(AdminCatalogService)));

    it('maps resource names and types', () => {
      expect(listingTypeOf('restaurants')).toBe('RESTAURANT');
      expect(listingTypeOf('hotels')).toBeNull();
      expect(listingTypeOf(undefined)).toBeNull();
    });

    it('lists the catalog with filters and changes a status', () => {
      service.list({ type: 'EVENT', status: 'INACTIVE', destinationId: 3 }, { page: 0, size: 20, sort: 'name,asc' }).subscribe();
      const list = http.expectOne((r) => r.url === `${API}/admin/listings`);
      expect(list.request.params.toString()).toBe('type=EVENT&status=INACTIVE&destinationId=3&page=0&size=20&sort=name,asc');
      list.flush(page([]));

      service.updateStatus(9, 'INACTIVE').subscribe();
      const status = http.expectOne(`${API}/admin/listings/9/status`);
      expect(status.request.method).toBe('PUT');
      expect(status.request.body).toEqual({ status: 'INACTIVE' });
      status.flush({});
    });

    it('uses the resource of each type for reads and writes', () => {
      const event: EventRequest = {
        destinationId: 1,
        name: 'Festival Gnaoua',
        description: 'Musiques du monde',
        address: null,
        latitude: null,
        longitude: null,
        imageUrl: null,
        status: 'ACTIVE',
        eventCategory: 'FESTIVAL',
        startDate: '2027-06-20',
        endDate: '2027-06-23',
        startTime: '18:00',
        price: null,
      };
      service.get('ACCOMMODATION', 2).subscribe();
      http.expectOne({ method: 'GET', url: `${API}/accommodations/2` }).flush({});
      service.create('EVENT', event).subscribe();
      const create = http.expectOne({ method: 'POST', url: `${API}/events` });
      expect(create.request.body).toEqual(event);
      create.flush({});
      service.update('ACTIVITY', 5, { ...event } as never).subscribe();
      http.expectOne({ method: 'PUT', url: `${API}/activities/5` }).flush({});
      service.delete('RESTAURANT', 7).subscribe();
      http.expectOne({ method: 'DELETE', url: `${API}/restaurants/7` }).flush(null);
    });
  });

  describe('AdminMediaService', () => {
    it('manages the media of a destination or a listing', () => {
      const service = TestBed.inject(AdminMediaService);
      const media = { mediaType: 'IMAGE' as const, url: 'https://img.example/a.jpg', caption: null, position: null };
      service.list({ kind: 'destination', id: 3 }).subscribe();
      http.expectOne({ method: 'GET', url: `${API}/destinations/3/media` }).flush([]);
      service.add({ kind: 'listing', id: 8 }, media).subscribe();
      const add = http.expectOne({ method: 'POST', url: `${API}/listings/8/media` });
      expect(add.request.body).toEqual(media);
      add.flush({});
      service.update(4, media).subscribe();
      http.expectOne({ method: 'PUT', url: `${API}/media/4` }).flush({});
      service.delete(4).subscribe();
      http.expectOne({ method: 'DELETE', url: `${API}/media/4` }).flush(null);
    });
  });

  describe('AdminUserService', () => {
    it('lists, reads and updates accounts', () => {
      const service = TestBed.inject(AdminUserService);
      service.list({ page: 2, size: 20, sort: 'email,asc' }).subscribe();
      expect(http.expectOne((r) => r.url === `${API}/admin/users`).request.params.toString()).toBe('page=2&size=20&sort=email,asc');
      service.get(5).subscribe();
      http.expectOne({ method: 'GET', url: `${API}/admin/users/5` }).flush({});
      service.updateRoles(5, ['USER', 'ADMIN']).subscribe();
      const roles = http.expectOne({ method: 'PUT', url: `${API}/admin/users/5/roles` });
      expect(roles.request.body).toEqual({ roles: ['USER', 'ADMIN'] });
      service.updateStatus(5, false).subscribe();
      const status = http.expectOne({ method: 'PUT', url: `${API}/admin/users/5/status` });
      expect(status.request.body).toEqual({ enabled: false });
      http.match(() => true).forEach((r) => r.flush({}));
    });
  });

  describe('AdminReviewService', () => {
    it('lists reviews by status, hides and deletes them', () => {
      const service = TestBed.inject(AdminReviewService);
      service.list(undefined, { page: 0, size: 10 }).subscribe();
      expect(http.expectOne((r) => r.url === `${API}/admin/reviews`).request.params.toString()).toBe('page=0&size=10');
      service.list('HIDDEN', { page: 0, size: 10 }).subscribe();
      expect(http.expectOne((r) => r.params.has('status')).request.params.get('status')).toBe('HIDDEN');
      service.updateStatus(3, 'HIDDEN').subscribe();
      expect(http.expectOne({ method: 'PUT', url: `${API}/admin/reviews/3/status` }).request.body).toEqual({ status: 'HIDDEN' });
      service.delete(3).subscribe();
      http.expectOne({ method: 'DELETE', url: `${API}/admin/reviews/3` });
      http.match(() => true).forEach((r) => r.flush({}));
    });

    it('filters by sentiment and runs a bounded sentiment backfill', () => {
      const service = TestBed.inject(AdminReviewService);
      service.list('VISIBLE', { page: 0, size: 10 }, 'NEGATIVE').subscribe();
      expect(http.expectOne((r) => r.url === `${API}/admin/reviews`).request.params.toString())
        .toBe('status=VISIBLE&sentiment=NEGATIVE&page=0&size=10');

      let analyzed = -1;
      service.backfillSentiment(20).subscribe((result) => (analyzed = result.analyzed));
      const backfill = http.expectOne((r) => r.url === `${API}/admin/reviews/sentiment/backfill`);
      expect(backfill.request.method).toBe('POST');
      expect(backfill.request.params.get('limit')).toBe('20');
      backfill.flush({ processed: 3, analyzed: 3, remaining: 0, model: 'gemini', message: '3 avis analysés' });
      expect(analyzed).toBe(3);
    });
  });

  describe('AdminReservationService', () => {
    it('lists, reads, confirms and rejects requests with an optional note', () => {
      const service = TestBed.inject(AdminReservationService);
      service.list({ status: 'PENDING', listingId: 4 }, { page: 0, size: 20, sort: 'createdAt,desc' }).subscribe();
      expect(http.expectOne((r) => r.url === `${API}/admin/reservations`).request.params.toString()).toBe(
        'status=PENDING&listingId=4&page=0&size=20&sort=createdAt,desc',
      );
      service.get(6).subscribe();
      http.expectOne({ method: 'GET', url: `${API}/admin/reservations/6` });
      service.confirm(6, null).subscribe();
      expect(http.expectOne({ method: 'POST', url: `${API}/admin/reservations/6/confirm` }).request.body).toEqual({ adminNote: null });
      service.reject(6, 'Complet').subscribe();
      expect(http.expectOne({ method: 'POST', url: `${API}/admin/reservations/6/reject` }).request.body).toEqual({ adminNote: 'Complet' });
      http.match(() => true).forEach((r) => r.flush({}));
    });
  });

  describe('AdminDashboardService', () => {
    it('computes the figures from the list endpoints, each one failing independently', async () => {
      const stats = firstValueFrom(TestBed.inject(AdminDashboardService).stats());
      const requests = http.match(() => true);
      expect(requests.length).toBe(13);
      for (const req of requests) {
        const p = req.request.params;
        const path = req.request.url.replace(API, '');
        if (path === '/admin/users') {
          req.flush(null, { status: 500, statusText: 'Error' });
        } else if (path === '/admin/reservations' && p.get('status') === 'PENDING') {
          expect(p.toString()).toBe('status=PENDING&page=0&size=5&sort=createdAt,desc');
          req.flush(page([{ id: 1 }], 0, 7, 5));
        } else {
          expect(p.get('size')).toBe('1');
          const total = { '/destinations': 12, '/admin/listings': p.get('status') === 'INACTIVE' ? 2 : 3, '/admin/reviews': 4, '/admin/reservations': 1 }[path];
          req.flush(page([], 0, total ?? 0, 1));
        }
      }
      const result = await stats;
      expect(result.destinations).toBe(12);
      expect(result.listings).toEqual({ ACCOMMODATION: 3, RESTAURANT: 3, ACTIVITY: 3, EVENT: 3 });
      expect(result.inactiveListings).toBe(2);
      expect(result.users).toBeNull();
      expect(result.reviews).toEqual({ VISIBLE: 4, HIDDEN: 4 });
      expect(result.reservations).toEqual({ PENDING: 7, CONFIRMED: 1, REJECTED: 1, CANCELLED: 1 });
      expect(result.latestPending.length).toBe(1);
      expect(result.failures).toBe(1);
    });
  });
});
