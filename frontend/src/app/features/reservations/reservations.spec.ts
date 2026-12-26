import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { authResponse } from '../../core/auth/auth.testing';
import { AuthService } from '../../core/auth/auth.service';
import { page } from '../catalog/accommodations/accommodation.testing';
import { moroccoToday } from '../catalog/shared/catalog-format';
import { failImage, loadImages } from '../../shared/images/image.testing';
import { resizedImageUrl } from '../../shared/images/image-url';
import { LISTING_PHOTO_CREDITS } from '../catalog/shared/listing-photo-credits';
import ReservationDetail from './reservation-detail/reservation-detail';
import { ReservationForm } from './reservation-form/reservation-form';
import ReservationList from './reservation-list/reservation-list';
import { addDays, canCancel, nightsBetween, reservationPeriod } from './reservation-rules';
import { reservation, targetSummary } from './reservation.testing';

const API = environment.apiBaseUrl;
const BASE = `${API}/reservations`;

const flush = (req: TestRequest, body: unknown) => req.flush(body as Parameters<TestRequest['flush']>[0]);

async function signIn(http: HttpTestingController): Promise<void> {
  const done = firstValueFrom(TestBed.inject(AuthService).login({ email: 'a', password: 'b' }));
  http.expectOne(`${API}/auth/login`).flush(authResponse());
  await done;
}

describe('Reservations', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'reservations', component: ReservationList },
            { path: 'reservations/:id', component: ReservationDetail },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('applies the date rules of the backend', () => {
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01');
    expect(nightsBetween('2027-03-12', '2027-03-14')).toBe(2);
    expect(reservationPeriod({ startDate: '2027-03-12', endDate: '2027-03-14' })).toBe('du 12 mars au 14 mars 2027 · 2 nuits');
    expect(reservationPeriod({ startDate: '2027-03-12', endDate: null })).toBe('le 12 mars 2027');
    expect(canCancel({ status: 'PENDING', startDate: '2027-03-12' }, '2027-03-12')).toBe(true);
    expect(canCancel({ status: 'CONFIRMED', startDate: '2027-03-11' }, '2027-03-12')).toBe(false);
    expect(canCancel({ status: 'REJECTED', startDate: '2027-04-01' }, '2027-03-12')).toBe(false);
    expect(canCancel({ status: 'CANCELLED', startDate: '2027-04-01' }, '2027-03-12')).toBe(false);
  });

  describe('request form', () => {
    let fixture: ComponentFixture<ReservationForm>;
    const el = () => fixture.nativeElement as HTMLElement;
    const text = () => el().textContent!.replace(/\s+/g, ' ');
    const type = (selector: string, value: string) => {
      const input = el().querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new Event('blur'));
    };
    const submit = async () => {
      el().querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      await fixture.whenStable();
    };
    const create = async (type: 'ACCOMMODATION' | 'ACTIVITY') => {
      fixture = TestBed.createComponent(ReservationForm);
      fixture.componentRef.setInput('listingId', 5);
      fixture.componentRef.setInput('listingType', type);
      fixture.componentRef.setInput('listingName', 'Riad Yasmine');
      await fixture.whenStable();
    };
    const today = moroccoToday();

    it('invites a visitor to sign in and come back', async () => {
      await create('ACCOMMODATION');

      const link = el().querySelector<HTMLAnchorElement>('a[href^="/auth/login"]')!;
      expect(link.textContent).toContain('Se connecter pour réserver');
      expect(link.getAttribute('href')).toContain('returnUrl=%2F');
      expect(el().querySelector('form')).toBeNull();
    });

    it('checks the stay dates before sending the request, then links to it', async () => {
      await signIn(http);
      await create('ACCOMMODATION');

      await submit();
      expect(text()).toContain('La date d’arrivée est obligatoire.');

      type('#reservation-start', addDays(today, -1));
      await fixture.whenStable();
      expect(el().querySelector('#reservation-dates-error')?.textContent).toContain('ne peut pas être dans le passé');

      type('#reservation-start', addDays(today, 10));
      type('#reservation-end', addDays(today, 10));
      await fixture.whenStable();
      expect(el().querySelector('#reservation-dates-error')?.textContent).toContain('postérieure à la date d’arrivée');

      type('#reservation-end', addDays(today, 41));
      await fixture.whenStable();
      expect(el().querySelector('#reservation-dates-error')?.textContent).toContain('ne peut pas dépasser 30 nuits');

      type('#reservation-start', addDays(today, 400));
      await fixture.whenStable();
      expect(el().querySelector('#reservation-dates-error')?.textContent).toContain('365 prochains jours');

      type('#reservation-start', addDays(today, 10));
      type('#reservation-end', addDays(today, 13));
      type('#reservation-guests', '21');
      await submit();
      expect(text()).toContain('compris entre 1 et 20');
      http.expectNone(BASE);

      type('#reservation-guests', '3');
      type('#reservation-message', '  Arrivée tardive  ');
      await fixture.whenStable();
      expect(text()).toContain('3 nuits');
      await submit();
      const req = http.expectOne({ method: 'POST', url: BASE });
      expect(req.request.body).toEqual({
        listingId: 5, startDate: addDays(today, 10), endDate: addDays(today, 13), guests: 3, message: 'Arrivée tardive',
      });
      flush(req, reservation(40, { startDate: addDays(today, 10), endDate: addDays(today, 13), guests: 3 }));
      await fixture.whenStable();

      expect(el().querySelector('[role="status"]')?.textContent).toContain('Demande envoyée');
      expect(el().querySelector('a[href="/reservations/40"]')?.textContent).toContain('Voir ma demande');
    });

    it('sends a single date for an activity and shows the refusals of the server', async () => {
      await signIn(http);
      await create('ACTIVITY');
      expect(el().querySelector('#reservation-end')).toBeNull();

      type('#reservation-start', addDays(today, 5));
      await submit();
      let req = http.expectOne({ method: 'POST', url: BASE });
      expect(req.request.body).toMatchObject({ listingId: 5, startDate: addDays(today, 5), endDate: null, guests: 2, message: null });
      req.flush(
        { status: 409, message: 'Vous avez déjà une demande en cours pour ce service à cette date', timestamp: '', error: '', path: '' },
        { status: 409, statusText: 'Conflict' },
      );
      await fixture.whenStable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('déjà une demande en cours');

      await submit();
      req = http.expectOne({ method: 'POST', url: BASE });
      req.flush(
        { status: 400, message: 'Les données envoyées sont invalides', timestamp: '', error: '', path: '', fieldErrors: { guests: 'Le nombre de personnes doit être compris entre 1 et 20' } },
        { status: 400, statusText: 'Bad Request' },
      );
      await fixture.whenStable();
      expect(el().querySelector('#reservation-guests-error')?.textContent).toContain('compris entre 1 et 20');
    });
  });

  describe('list', () => {
    let harness: RouterTestingHarness;
    const el = () => harness.routeNativeElement!;
    const text = () => el().textContent!.replace(/\s+/g, ' ');

    beforeEach(async () => {
      await signIn(http);
      harness = await RouterTestingHarness.create();
    });

    it('lists the requests and filters them by status', async () => {
      await harness.navigateByUrl('/reservations?page=2');
      const req = http.expectOne((r) => r.url === BASE);
      expect(req.request.params.toString()).toBe('page=1&size=10&sort=createdAt,desc');
      flush(req, page([reservation(40), reservation(41, { status: 'CONFIRMED', listing: targetSummary('ACTIVITY', 9, { name: 'Quad à Agafay' }), endDate: null })], 1, 12, 10));
      await harness.fixture.whenStable();

      expect(el().querySelector('#reservations-count')?.textContent).toContain('12 demandes');
      expect(el().querySelector('a[href="/reservations/40"]')?.textContent).toContain('Riad Yasmine');
      expect(text()).toContain('du 12 mars au 14 mars 2027 · 2 nuits · 2 personnes');
      expect(text()).toContain('Confirmée');
      expect(el().querySelector('nav[aria-label="Pages des réservations"]')).toBeTruthy();

      [...el().querySelectorAll<HTMLButtonElement>('.chip')].find((b) => b.textContent?.includes('Annulées'))!.click();
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/reservations?status=CANCELLED');
      const filtered = http.expectOne((r) => r.url === BASE);
      expect(filtered.request.params.toString()).toBe('status=CANCELLED&page=0&size=10&sort=createdAt,desc');
      flush(filtered, page([]));
      await harness.fixture.whenStable();
      expect(text()).toContain('Aucune demande « annulée »');
      expect(el().querySelector('.chip[aria-pressed="true"]')?.textContent).toContain('Annulées');
    });

    it('shows the empty state and the error state with retry', async () => {
      await harness.navigateByUrl('/reservations');
      flush(http.expectOne((r) => r.url === BASE), page([]));
      await harness.fixture.whenStable();
      expect(text()).toContain('Aucune demande de réservation');

      await harness.navigateByUrl('/reservations?status=PENDING');
      http.expectOne((r) => r.url === BASE).flush(null, { status: 503, statusText: 'Unavailable' });
      await harness.fixture.whenStable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger vos réservations');
      el().querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
      await harness.fixture.whenStable();
      flush(http.expectOne((r) => r.url === BASE), page([reservation(40)]));
    });

    it('credits a reused photo above the card link, and nothing for an unknown photo', async () => {
      const credit = LISTING_PHOTO_CREDITS[0];
      await harness.navigateByUrl('/reservations');
      flush(http.expectOne((r) => r.url === BASE), page([
        reservation(40, { listing: targetSummary('ACTIVITY', 9, { name: 'Visite', imageUrl: credit.imageUrl }) }),
        reservation(41, { listing: targetSummary('ACTIVITY', 10, { imageUrl: 'https://example.org/sans-licence.jpg' }) }),
      ]));
      await harness.fixture.whenStable();

      const [first, second] = [...el().querySelectorAll('li')];
      expect(first.querySelector('img')?.alt).toBe(credit.description);
      expect(first.querySelector('img')?.getAttribute('src')).toBe(resizedImageUrl(credit.imageUrl, 500));
      expect(el().querySelector('mt-photo-credit')).toBeNull();
      loadImages([first.querySelector('img')!]);
      await harness.fixture.whenStable();
      const line = first.querySelector<HTMLElement>('mt-photo-credit')!;
      expect(line.classList).toContain('z-10');
      expect([...line.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([credit.sourceUrl, credit.licenseUrl]);
      expect(line.textContent).toContain(credit.author);
      expect(second.querySelector('img')?.alt).toBe('');
      expect(second.querySelector('mt-photo-credit')).toBeNull();

      failImage(second.querySelector('img')!);
      await harness.fixture.whenStable();
      expect(second.querySelector('img')).toBeNull();
      expect(second.querySelector('mt-zellige-placeholder.bg-zellige')).toBeTruthy();
      expect(first.querySelector('mt-photo-credit')?.textContent).toContain(credit.author);
    });
  });

  describe('detail', () => {
    let harness: RouterTestingHarness;
    const el = () => harness.routeNativeElement!;
    const text = () => el().textContent!.replace(/\s+/g, ' ');
    const button = (label: string) =>
      [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim().startsWith(label));
    const future = addDays(moroccoToday(), 30);

    beforeEach(async () => {
      await signIn(http);
      harness = await RouterTestingHarness.create();
    });

    it('cancels a pending request after confirmation', async () => {
      await harness.navigateByUrl('/reservations/40');
      flush(http.expectOne(`${BASE}/40`), reservation(40, { startDate: future, endDate: addDays(future, 2), message: 'Arrivée vers 22 h' }));
      await harness.fixture.whenStable();

      expect(el().querySelector('h1')?.textContent).toContain('Riad Yasmine');
      expect(text()).toContain('En attente');
      expect(text()).toContain('Arrivée vers 22 h');
      expect(el().querySelector('a[href="/catalog/accommodations/5"]')).toBeTruthy();

      button('Annuler la demande')!.click();
      await harness.fixture.whenStable();
      expect(el().querySelector('[role="alertdialog"]')?.textContent).toContain('Annuler cette demande ?');
      button('Garder la demande')!.click();
      await harness.fixture.whenStable();
      expect(el().querySelector('[role="alertdialog"]')).toBeNull();
      http.expectNone(`${BASE}/40/cancel`);

      button('Annuler la demande')!.click();
      await harness.fixture.whenStable();
      button('Oui, annuler')!.click();
      const req = http.expectOne({ method: 'POST', url: `${BASE}/40/cancel` });
      flush(req, reservation(40, { status: 'CANCELLED', startDate: future, endDate: addDays(future, 2) }));
      await harness.fixture.whenStable();

      expect(el().querySelector('[role="status"]')?.textContent).toContain('Votre demande a été annulée.');
      expect(text()).toContain('Annulée');
      expect(button('Annuler la demande')).toBeUndefined();
    });

    it('shows the refusal of a cancellation and hides it for final statuses', async () => {
      await harness.navigateByUrl('/reservations/40');
      flush(http.expectOne(`${BASE}/40`), reservation(40, { status: 'CONFIRMED', startDate: future, adminNote: 'À bientôt !' }));
      await harness.fixture.whenStable();
      expect(text()).toContain('À bientôt !');

      button('Annuler la demande')!.click();
      await harness.fixture.whenStable();
      button('Oui, annuler')!.click();
      http.expectOne(`${BASE}/40/cancel`).flush(
        { status: 422, message: 'Impossible d\'annuler une réservation déjà commencée', timestamp: '', error: '', path: '' },
        { status: 422, statusText: 'Unprocessable' },
      );
      await harness.fixture.whenStable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('déjà commencée');

      await harness.navigateByUrl('/reservations/41');
      flush(http.expectOne(`${BASE}/41`), reservation(41, { status: 'REJECTED', startDate: future }));
      await harness.fixture.whenStable();
      expect(button('Annuler la demande')).toBeUndefined();
      expect(text()).toContain('Refusée');
    });

    it('shows "not found" for an unknown or foreign request', async () => {
      await harness.navigateByUrl('/reservations/99');
      http.expectOne(`${BASE}/99`).flush(null, { status: 404, statusText: 'Not Found' });
      await harness.fixture.whenStable();
      expect(el().querySelector('h1')?.textContent).toContain('Réservation introuvable');

      await harness.navigateByUrl('/reservations/abc');
      await harness.fixture.whenStable();
      expect(el().querySelector('h1')?.textContent).toContain('Réservation introuvable');
    });

    it('credits a reused photo next to the listing link, outside of it', async () => {
      const credit = LISTING_PHOTO_CREDITS[1];
      await harness.navigateByUrl('/reservations/40');
      flush(http.expectOne(`${BASE}/40`), reservation(40, { listing: targetSummary('ACTIVITY', 9, { imageUrl: credit.imageUrl }) }));
      await harness.fixture.whenStable();
      expect(el().querySelector('mt-photo-credit')).toBeNull();
      loadImages(el());
      await harness.fixture.whenStable();

      const line = el().querySelector<HTMLElement>('mt-photo-credit')!;
      expect(line.closest('a')).toBeNull();
      expect([...line.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([credit.sourceUrl, credit.licenseUrl]);
      expect(el().querySelector('a[href="/catalog/activities/9"] img')?.getAttribute('alt')).toBe(credit.description);
    });

    it('replaces the listing photo by the zellige only after three failures, without credit', async () => {
      const credit = LISTING_PHOTO_CREDITS[1];
      await harness.navigateByUrl('/reservations/40');
      flush(http.expectOne(`${BASE}/40`), reservation(40, { listing: targetSummary('ACTIVITY', 9, { imageUrl: credit.imageUrl }) }));
      await harness.fixture.whenStable();

      failImage(el().querySelector('a[href="/catalog/activities/9"] img')!);
      await harness.fixture.whenStable();
      expect(el().querySelector('a[href="/catalog/activities/9"] img')).toBeNull();
      expect(el().querySelector('a[href="/catalog/activities/9"] .bg-zellige')).toBeTruthy();
      expect(el().querySelector('mt-photo-credit')).toBeNull();
    });
  });
});
