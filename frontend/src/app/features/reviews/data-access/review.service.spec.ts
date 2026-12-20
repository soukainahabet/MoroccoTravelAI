import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { Review } from '../../../core/api/review';
import { page } from '../../catalog/accommodations/accommodation.testing';
import { review, targetSummary } from '../../reservations/reservation.testing';
import { ReviewService } from './review.service';

describe('ReviewService', () => {
  let service: ReviewService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/reviews`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ReviewService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the rating summary of a destination', () => {
    service.destinationSummary(3).subscribe();

    const req = http.expectOne((r) => r.url === `${base}/summary`);
    expect(req.request.params.toString()).toBe('destinationId=3');
    req.flush({});
  });

  it('reads the visible reviews of a destination, with an allowed sort', () => {
    service.destinationReviews(3, { page: 0, size: 3, sort: 'createdAt,desc' }).subscribe();

    const req = http.expectOne((r) => r.url === base);
    expect(req.request.params.toString()).toBe('destinationId=3&page=0&size=3&sort=createdAt,desc');
    req.flush({});
  });

  it('reads the rating summary and the reviews of a listing', () => {
    service.listingSummary(8).subscribe();
    service.listingReviews(8, { page: 0, size: 3, sort: 'createdAt,desc' }).subscribe();

    expect(http.expectOne((r) => r.url === `${base}/summary`).request.params.toString()).toBe('listingId=8');
    expect(http.expectOne((r) => r.url === base).request.params.toString()).toBe('listingId=8&page=0&size=3&sort=createdAt,desc');
    http.match(() => true).forEach((req) => req.flush({}));
  });

  it('creates a review of a destination or a listing, then edits and deletes it', () => {
    service.create({ kind: 'destination', id: 3 }, { rating: 5, comment: 'Superbe' }).subscribe();
    service.create({ kind: 'listing', id: 8 }, { rating: 2, comment: null }).subscribe();
    service.update(11, { rating: 4, comment: null }).subscribe();
    service.delete(11).subscribe();

    const [destination, listing] = http.match({ method: 'POST', url: base });
    expect(destination.request.body).toEqual({ destinationId: 3, rating: 5, comment: 'Superbe' });
    expect(listing.request.body).toEqual({ listingId: 8, rating: 2, comment: null });
    const update = http.expectOne({ method: 'PUT', url: `${base}/11` });
    expect(update.request.body).toEqual({ rating: 4, comment: null });
    http.expectOne({ method: 'DELETE', url: `${base}/11` }).flush(null);
    [destination, listing, update].forEach((req) => req.flush({}));
  });

  it("finds the user's own review of a target, hidden ones included, across pages", () => {
    const mine = `${environment.apiBaseUrl}/users/me/reviews`;
    let found: Review | null | undefined;
    service.findMine({ kind: 'destination', id: 3 }).subscribe((value) => (found = value));

    const first = http.expectOne((r) => r.url === mine);
    expect(first.request.params.toString()).toBe('page=0&size=100&sort=id,desc');
    first.flush(page([review(1, targetSummary('RESTAURANT', 3))], 0, 101, 100));
    http.expectOne((r) => r.url === mine).flush(page([review(2, targetSummary('DESTINATION', 3), { status: 'HIDDEN' })], 1, 101, 100));
    expect(found?.id).toBe(2);

    service.findMine({ kind: 'listing', id: 9 }).subscribe((value) => (found = value));
    http.expectOne((r) => r.url === mine).flush(page([], 0, 0, 100));
    expect(found).toBeNull();
  });
});
