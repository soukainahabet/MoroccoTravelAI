import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../environments/environment';
import { Restaurant } from '../../../core/api/listing';
import { page } from '../../catalog/accommodations/accommodation.testing';
import { apiError, destination, dom, flush, listingSummary, validationError } from '../shared/admin.testing';
import ListingAdminForm from './listing-admin-form';
import ListingAdminList from './listing-admin-list';

const API = environment.apiBaseUrl;

const restaurant = (overrides: Partial<Restaurant> = {}): Restaurant => ({
  id: 7,
  destination: { id: 1, name: 'Marrakech', city: 'Marrakech', region: 'Marrakech-Safi' },
  name: 'Dar Yacout',
  description: 'Cuisine marocaine',
  address: null,
  latitude: null,
  longitude: null,
  imageUrl: null,
  status: 'ACTIVE',
  cuisine: 'Marocaine',
  priceRange: 'EXPENSIVE',
  averagePrice: 450,
  openingHours: [{ dayOfWeek: 'MONDAY', opensAt: '12:00:00', closesAt: '15:00:00' }],
  createdAt: '',
  updatedAt: '',
  ...overrides,
});

describe('Catalog administration', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  const { el, text, stable, button, type, select } = dom(() => harness);
  const errorOf = (id: string) => el().querySelector(`#${id}-error`)?.textContent?.trim();
  const answerDestinations = () =>
    flush(http.expectOne((r) => r.url === `${API}/destinations`), page([destination(1, { name: 'Marrakech' }), destination(2, { name: 'Essaouira' })], 0, 2, 100));

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'admin/catalog', component: ListingAdminList },
            { path: 'admin/catalog/new/:resource', component: ListingAdminForm },
            { path: 'admin/catalog/:resource/:id/edit', component: ListingAdminForm },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  describe('form', () => {
    it('creates an event, checking its dates and type-specific fields first', async () => {
      await harness.navigateByUrl('/admin/catalog/new/events');
      answerDestinations();
      await stable();
      expect(el().querySelector('#listing-cuisine')).toBeNull();

      type('#listing-name', 'Festival Gnaoua');
      type('#listing-start-date', '2027-06-23');
      type('#listing-end-date', '2027-06-20');
      type('#listing-price', '-5');
      button('Créer le service').click();
      await stable();
      expect(errorOf('listing-destination')).toBe('La destination est obligatoire.');
      expect(errorOf('listing-description')).toBe('La description est obligatoire.');
      expect(errorOf('listing-event-category')).toBe('La catégorie est obligatoire.');
      expect(errorOf('listing-end-date')).toContain('postérieure ou égale');
      expect(errorOf('listing-price')).toBe('La valeur minimale est 0.');
      http.expectNone(`${API}/events`);

      select('#listing-destination', el().querySelector<HTMLSelectElement>('#listing-destination')!.options[2].value);
      type('#listing-description', 'Musiques du monde');
      select('#listing-event-category', 'FESTIVAL');
      type('#listing-end-date', '2027-06-26');
      type('#listing-price', '150.5');
      type('#listing-start-time', '18:30');
      button('Créer le service').click();
      await stable();

      const req = http.expectOne(`${API}/events`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        destinationId: 2,
        name: 'Festival Gnaoua',
        description: 'Musiques du monde',
        address: null,
        latitude: null,
        longitude: null,
        imageUrl: null,
        status: 'ACTIVE',
        eventCategory: 'FESTIVAL',
        startDate: '2027-06-23',
        endDate: '2027-06-26',
        startTime: '18:30',
        price: 150.5,
      });
      flush(req, { id: 40 });
      await stable();
      expect(TestBed.inject(Router).url).toBe('/admin/catalog/events/40/edit');
      answerDestinations();
      flush(http.expectOne(`${API}/events/40`), { ...restaurant(), ...req.request.body, id: 40, destination: { id: 2, name: 'Essaouira', city: 'Essaouira', region: '' } });
      await stable();
      flush(http.expectOne(`${API}/listings/40/media`), []);
      await stable();
      expect(text()).toContain('Le service a été créé');
      expect(el().querySelector<HTMLInputElement>('#listing-start-time')?.value).toBe('18:30');
    });

    it('edits a restaurant with its opening hours and maps nested server errors', async () => {
      await harness.navigateByUrl('/admin/catalog/restaurants/7/edit');
      answerDestinations();
      flush(http.expectOne(`${API}/restaurants/7`), restaurant());
      await stable();
      flush(http.expectOne(`${API}/listings/7/media`), []);
      await stable();

      expect(el().querySelector<HTMLInputElement>('#listing-name')?.value).toBe('Dar Yacout');
      expect(el().querySelector<HTMLInputElement>('#slot-opens-0')?.value).toBe('12:00');
      expect(el().querySelector('#listing-start-date')).toBeNull();

      // A second slot starting at the same time the same day is refused before sending.
      button('Ajouter une plage horaire').click();
      await stable();
      type('#slot-opens-1', '12:00');
      type('#slot-closes-1', '12:00');
      button('Enregistrer').click();
      await stable();
      expect(text()).toContain('Deux plages du même jour ne peuvent pas commencer à la même heure.');
      expect(el().querySelector('#slot-error-1')?.textContent).toContain('doivent être différentes');
      http.expectNone(`${API}/restaurants/7`);

      select('#slot-day-1', 'FRIDAY');
      type('#slot-opens-1', '19:00');
      type('#slot-closes-1', '01:00');
      button('Enregistrer').click();
      await stable();
      const put = http.expectOne(`${API}/restaurants/7`);
      expect(put.request.method).toBe('PUT');
      expect(put.request.body).toMatchObject({
        destinationId: 1,
        cuisine: 'Marocaine',
        priceRange: 'EXPENSIVE',
        averagePrice: 450,
        openingHours: [
          { dayOfWeek: 'MONDAY', opensAt: '12:00', closesAt: '15:00' },
          { dayOfWeek: 'FRIDAY', opensAt: '19:00', closesAt: '01:00' },
        ],
      });
      expect(put.request.body).not.toHaveProperty('accommodationType');
      flush(put, validationError({ 'openingHours[1].opensAt': 'L\'heure d\'ouverture est obligatoire', cuisine: 'Trop long' }), {
        status: 400,
        statusText: 'Bad Request',
      });
      await stable();
      expect(el().querySelector('#slot-error-1')?.textContent).toContain('L\'heure d\'ouverture est obligatoire');
      expect(errorOf('listing-cuisine')).toBe('Trop long');
    });
  });

  describe('list', () => {
    it('filters, publishes and shows the refusal of a deletion', async () => {
      await harness.navigateByUrl('/admin/catalog?type=RESTAURANT&status=INACTIVE');
      answerDestinations();
      const list = http.expectOne((r) => r.url === `${API}/admin/listings`);
      expect(list.request.params.toString()).toBe('type=RESTAURANT&status=INACTIVE&page=0&size=20&sort=name,asc');
      flush(list, page([listingSummary(7, { name: 'Dar Yacout', status: 'INACTIVE' })], 0, 1, 20));
      await stable();
      expect(el().querySelector('a[href="/admin/catalog/restaurants/7/edit"]')).not.toBeNull();

      button('Publier').click();
      await stable();
      const status = http.expectOne(`${API}/admin/listings/7/status`);
      expect(status.request.body).toEqual({ status: 'ACTIVE' });
      flush(status, listingSummary(7, { status: 'ACTIVE' }));
      await stable();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('« Dar Yacout » est maintenant publié.');
      flush(http.expectOne((r) => r.url === `${API}/admin/listings`), page([listingSummary(7, { name: 'Dar Yacout' })], 0, 1, 20));
      await stable();

      button('Supprimer').click();
      await stable();
      const dialog = el().querySelector('[role="alertdialog"]')!;
      [...dialog.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Supprimer')!.click();
      await stable();
      flush(http.expectOne({ method: 'DELETE', url: `${API}/restaurants/7` }), apiError(422, 'Ce service a des demandes de réservation : désactivez-le'), {
        status: 422,
        statusText: 'Unprocessable',
      });
      await stable();
      expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('désactivez-le');
      [...dialog.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Annuler')!.click();
      await stable();
      expect(el().querySelector('[role="alertdialog"]')).toBeNull();
    });
  });
});
