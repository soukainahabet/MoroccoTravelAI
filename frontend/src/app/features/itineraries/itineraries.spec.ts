import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../environments/environment';
import { page } from '../catalog/accommodations/accommodation.testing';
import ItineraryDetail from './itinerary-detail/itinerary-detail';
import ItineraryForm from './itinerary-form/itinerary-form';
import { itineraryDays, itineraryPeriod, parseId } from './itinerary-format';
import ItineraryList from './itinerary-list/itinerary-list';
import { itinerary, step, target } from './itinerary.testing';
import { failImage, loadImages } from '../../shared/images/image.testing';
import { resizedImageUrl } from '../../shared/images/image-url';
import { PHOTO_CREDITS } from '../destinations/photo-credits';
import { legacyStep, legacyTrip } from '../planner/planner-meta.testing';

const API = `${environment.apiBaseUrl}/itineraries`;

describe('Itineraries', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const el = () => harness.routeNativeElement!;
  const text = () => el().textContent!.replace(/\s+/g, ' ');
  const stable = () => harness.fixture.whenStable();
  const button = (label: string) => [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim().startsWith(label))!;
  const type = (selector: string, value: string) => {
    const input = el().querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const flush = (req: TestRequest, body: unknown) => req.flush(body as Parameters<TestRequest['flush']>[0]);

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'itineraries', component: ItineraryList },
            { path: 'itineraries/new', component: ItineraryForm },
            { path: 'itineraries/:id', component: ItineraryDetail },
            { path: 'itineraries/:id/edit', component: ItineraryForm },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  it('formats periods and ids', () => {
    expect(itineraryPeriod('2027-04-03', '2027-04-09')).toBe('du 3 avr. au 9 avril 2027');
    expect(itineraryPeriod(null, null)).toBe('Dates libres');
    expect(itineraryDays('2027-04-03', '2027-04-09')).toBe(7);
    expect(parseId('12')).toBe(12);
    expect(parseId('0')).toBeNull();
    expect(parseId('abc')).toBeNull();
  });

  describe('list', () => {
    it('shows the itineraries of the requested page', async () => {
      await harness.navigateByUrl('/itineraries?page=2');
      const req = http.expectOne((r) => r.url === API);
      expect(req.request.params.toString()).toBe('page=1&size=12&sort=updatedAt,desc');
      flush(req, page([itinerary()], 1, 13));
      await stable();
      expect(el().querySelector('#itineraries-count')?.textContent).toContain('13 itinéraires');
      expect(el().querySelector('a[href="/itineraries/3"]')?.textContent).toContain('Une semaine dans le Nord');
      expect(text()).toContain('du 3 avr. au 9 avril 2027 · 7 jours');
    });

    it('shows the empty state and the error state with retry', async () => {
      await harness.navigateByUrl('/itineraries');
      flush(http.expectOne((r) => r.url === API), page([]));
      await stable();
      expect(text()).toContain('Aucun itinéraire pour le moment');
      expect(el().querySelectorAll('a[href="/itineraries/new"]').length).toBe(2);

      await harness.navigateByUrl('/itineraries?page=3');
      http.expectOne((r) => r.url === API).flush(null, { status: 503, statusText: 'Unavailable' });
      await stable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('Impossible de charger vos itinéraires');
      button('Réessayer').click();
      await stable();
      flush(http.expectOne((r) => r.url === API), page([itinerary()], 2, 25));
    });
  });

  describe('form', () => {
    it('creates an itinerary, checking the dates first', async () => {
      await harness.navigateByUrl('/itineraries/new');
      type('#itinerary-title', ' Sud marocain ');
      type('#itinerary-start', '2027-05-10');
      type('#itinerary-end', '2027-05-01');
      button('Créer l’itinéraire').click();
      await stable();
      expect(el().querySelector('#itinerary-date-error')?.textContent).toContain('postérieure ou égale');
      http.expectNone(API);

      type('#itinerary-end', '2027-05-15');
      button('Créer l’itinéraire').click();
      await stable();
      const req = http.expectOne(API);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        title: 'Sud marocain', description: null, startDate: '2027-05-10', endDate: '2027-05-15',
        travelerProfile: null, travelerCount: null, budget: null, mainDestinationId: null, preferences: [],
      });
      flush(req, itinerary({ id: 8 }));
      await stable();
      expect(TestBed.inject(Router).url).toBe('/itineraries/8');
      flush(http.expectOne(`${API}/8`), itinerary({ id: 8 }));
    });

    it('edits an existing itinerary and shows the server refusal', async () => {
      await harness.navigateByUrl('/itineraries/3/edit');
      flush(http.expectOne(`${API}/3`), itinerary());
      await stable();
      expect(el().querySelector<HTMLInputElement>('#itinerary-title')?.value).toBe('Une semaine dans le Nord');

      type('#itinerary-start', '2027-04-05');
      button('Enregistrer').click();
      await stable();
      const req = http.expectOne(`${API}/3`);
      expect(req.request.method).toBe('PUT');
      req.flush({ status: 400, message: 'Des étapes sont datées hors des nouvelles dates' }, { status: 400, statusText: 'Bad Request' });
      await stable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('Des étapes sont datées hors des nouvelles dates');
    });

    it('never sends the theme nor the standing, so the server keeps those chosen in the planner or the assistant', async () => {
      await harness.navigateByUrl('/itineraries/3/edit');
      flush(http.expectOne(`${API}/3`), itinerary({ theme: 'SAHARA_DESERT', standing: 'LUXURY_RIAD',
        stops: [{ position: 0, destination: { id: 9, name: 'Fès', city: 'Fès', region: 'Fès-Meknès' } }] }));
      await stable();
      expect(el().querySelector('#planner-stop-choice, [data-testid="planner-stops"]')).toBeNull();
      expect(el().querySelector('#itinerary-theme, #itinerary-standing, select[formcontrolname="theme"]')).toBeNull();

      type('#itinerary-title', 'Désert et riads');
      button('Enregistrer').click();
      await stable();
      const req = http.expectOne(`${API}/3`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body.title).toBe('Désert et riads');
      expect(req.request.body).not.toHaveProperty('theme'); // absent = kept by the server (three-state)
      expect(req.request.body).not.toHaveProperty('standing');
      expect(req.request.body).not.toHaveProperty('stopDestinationIds'); // stops kept: only the planner form manages them
      req.flush(itinerary({ theme: 'SAHARA_DESERT', standing: 'LUXURY_RIAD' }));
      await stable();
      http.match(() => true).forEach((r) => r.flush(itinerary({ theme: 'SAHARA_DESERT', standing: 'LUXURY_RIAD' }))); // detail page
      await stable();
    });
  });

  describe('detail', () => {
    const open = async (value = itinerary({ items: [step(2, 1), step(1, 0, { visitDate: '2027-04-04', durationMinutes: 90, notes: 'Médina' })] })) => {
      await harness.navigateByUrl('/itineraries/3');
      flush(http.expectOne(`${API}/3`), value);
      await stable();
    };

    it('shows the steps in order with their details and links', async () => {
      await open();
      const steps = [...el().querySelectorAll('ol > li')];
      expect(steps.map((li) => li.querySelector('h3')?.textContent?.trim())).toEqual(['Étape 1', 'Étape 2']);
      expect(steps[0].textContent).toContain('Le 4 avril 2027');
      expect(steps[0].textContent).toContain('1 h 30');
      expect(steps[0].querySelector('a')?.getAttribute('href')).toBe('/destinations/101');
      expect(steps[0].querySelector<HTMLButtonElement>('button[aria-label^="Monter"]')?.disabled).toBe(true);
    });

    it('credits a reused destination photo next to its thumbnail, and no other photo', async () => {
      const credit = PHOTO_CREDITS[2];
      await open(itinerary({ items: [
        step(1, 0, { target: target('DESTINATION', 433, { name: 'Casablanca', imageUrl: credit.imageUrl }) }),
        step(2, 1, { target: target('DESTINATION', 434, { name: 'Fès', imageUrl: 'https://example.org/fes.jpg' }) }),
      ] }));

      const [first, second] = [...el().querySelectorAll('ol > li')];
      expect(first.querySelector('img')?.getAttribute('src')).toBe(resizedImageUrl(credit.imageUrl, 500));
      expect(first.querySelector('img')?.getAttribute('referrerpolicy')).toBe('no-referrer');
      expect(first.querySelector('mt-photo-credit')).toBeNull();
      loadImages([first.querySelector('img')!]);
      await stable();
      const line = first.querySelector<HTMLElement>('mt-photo-credit')!;
      // Hidden with the thumbnail on small screens, visible with it from sm up
      expect(line.classList).toContain('sm:block');
      expect([...line.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([credit.sourceUrl, credit.licenseUrl]);
      expect(line.textContent).toContain(credit.author);
      expect(first.querySelector('h3 a')?.getAttribute('href')).toBe('/destinations/433');

      expect(second.querySelector('img')?.getAttribute('src')).toBe('https://example.org/fes.jpg');
      expect(second.querySelector('mt-photo-credit')).toBeNull();

      // Given up after three failures: the thumbnail goes, the step stays; the other photo keeps its credit
      failImage(second.querySelector('img')!);
      await stable();
      expect(second.querySelector('img')).toBeNull();
      expect(second.querySelector('mt-photo-credit')).toBeNull();
      expect(second.querySelector('h3')?.textContent).toContain('Fès');
      expect(first.querySelector('mt-photo-credit')?.textContent).toContain(credit.author);
    });

    it('reorders, edits and removes steps', async () => {
      await open();
      el().querySelector<HTMLButtonElement>('button[aria-label="Descendre « Étape 1 »"]')!.click();
      const order = http.expectOne(`${API}/3/items/order`);
      expect(order.request.body).toEqual({ itemIds: [2, 1] });
      flush(order, itinerary({ items: [step(2, 0), step(1, 1)] }));
      await stable();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('« Étape 1 » est maintenant l’étape 2.');

      button('Modifier « Étape 2 »').click();
      await stable();
      type('#step-duration', '120');
      button('Enregistrer').click();
      const update = http.expectOne(`${API}/3/items/2`);
      expect(update.request.body).toEqual({ destinationId: 102, listingId: null, visitDate: null, durationMinutes: 120, notes: null, startTime: null, mealType: null });
      flush(update, itinerary({ items: [step(2, 0, { durationMinutes: 120 }), step(1, 1)] }));
      await stable();

      button('Retirer « Étape 1 »').click();
      const removal = http.expectOne(`${API}/3/items/1`);
      expect(removal.request.method).toBe('DELETE');
      removal.flush({ status: 422, message: 'Opération impossible' }, { status: 422, statusText: 'Unprocessable' });
      await stable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('Opération impossible');
    });

    it('keeps searching the whole catalog for every type, without any city filter (P1.c.4.c.4.3.b)', async () => {
      await open(itinerary());
      button('Ajouter une étape').click();
      await stable();
      button('Activité').click();
      await stable();
      button('Rechercher').click();
      const search = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/activities`);
      expect(search.request.params.toString()).toBe('page=0&size=8&sort=name,asc');
      expect(search.request.params.has('destinationId')).toBe(false);
      flush(search, page([{ id: 60, name: 'Kitesurf', destination: { id: 4, name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi' } }]));
      await stable();
      expect(el().querySelector('[data-testid="picker-city-changed"]')).toBeNull();
      button('Choisir').click();
      await stable();
      expect(text()).toContain('Kitesurf');
      expect(el().querySelector('#picker-term')).toBeNull(); // the chosen activity replaces the search
    });

    it('adds a listing found in the catalog', async () => {
      await open(itinerary());
      expect(text()).toContain('Aucune étape pour le moment');
      button('Ajouter une étape').click();
      await stable();
      button('Restaurant').click();
      await stable();
      type('#picker-term', 'dar');
      button('Rechercher').click();
      const search = http.expectOne((r) => r.url === `${environment.apiBaseUrl}/restaurants`);
      expect(search.request.params.toString()).toBe('name=dar&page=0&size=8&sort=name,asc');
      flush(search, page([{ id: 30, name: 'Dar Yacout', destination: { id: 4, name: 'Marrakech', city: 'Marrakech', region: 'Marrakech-Safi' } }]));
      await stable();
      button('Choisir').click();
      await stable();
      type('#step-date', '2027-04-05');
      button('Ajouter l’étape').click();
      const add = http.expectOne(`${API}/3/items`);
      expect(add.request.body).toEqual({ destinationId: null, listingId: 30, visitDate: '2027-04-05', durationMinutes: null, notes: null });
      flush(add, itinerary({ items: [step(5, 0, { target: target('RESTAURANT', 30, { name: 'Dar Yacout', city: 'Marrakech' }) })] }));
      await stable();
      expect(el().querySelector('ol a')?.getAttribute('href')).toBe('/catalog/restaurants/30');
    });

    it('keeps the time and meal of a planner step when it is edited here (listing target)', async () => {
      await open(
        itinerary({
          description: 'Avec les enfants',
          travelerProfile: 'FAMILY',
          travelerCount: 4,
          items: [step(1, 0, { target: target('RESTAURANT', 31, { name: 'Dar Yacout' }), startTime: '12:30:00', mealType: 'LUNCH', notes: 'Terrasse' })],
        }),
      );
      expect(el().querySelector('a[href="/planner/3"]')).toBeTruthy();
      button('Modifier « Dar Yacout »').click();
      await stable();
      type('#step-notes', 'Terrasse vue mer');
      button('Enregistrer').click();
      const update = http.expectOne(`${API}/3/items/1`);
      expect(update.request.body).toEqual({ destinationId: null, listingId: 31, visitDate: null, durationMinutes: null, notes: 'Terrasse vue mer', startTime: '12:30', mealType: 'LUNCH' });
      flush(update, itinerary());
      await stable();
    });

    it('hides the legacy planner blocks saved before V11, and moves their data to the typed fields', async () => {
      const notes = legacyStep('Terrasse', { kind: 'restaurant', time: '12:30', meal: 'LUNCH' });
      await open(
        itinerary({
          description: legacyTrip('Avec les enfants', { profile: 'FAMILY', travellers: 4, budget: 5000, destinationId: 4, preferences: [] }),
          items: [step(1, 0, { target: target('RESTAURANT', 31, { name: 'Étape 1' }), notes })],
        }),
      );
      expect(text()).toContain('Avec les enfants');
      expect(text()).not.toContain('[mt');
      expect(el().querySelector('a[href="/itineraries/3"]') ?? el().querySelector('a[href="/planner/3"]')).toBeTruthy();

      button('Modifier « Étape 1 »').click();
      await stable();
      expect(el().querySelector<HTMLTextAreaElement>('#step-notes')?.value).toBe('Terrasse');
      type('#step-notes', 'Terrasse vue mer');
      button('Enregistrer').click();
      const update = http.expectOne(`${API}/3/items/1`);
      expect(update.request.body).toEqual({ destinationId: null, listingId: 31, visitDate: null, durationMinutes: null, notes: 'Terrasse vue mer', startTime: '12:30', mealType: 'LUNCH' });
      flush(update, itinerary());
      await stable();
    });

    it('deletes the itinerary after confirmation', async () => {
      await open();
      button('Supprimer').click();
      await stable();
      expect(el().querySelector('[role="alertdialog"]')).toBeTruthy();
      button('Oui, supprimer').click();
      http.expectOne(`${API}/3`).flush(null, { status: 204, statusText: 'No Content' });
      await stable();
      expect(TestBed.inject(Router).url).toBe('/itineraries');
      flush(http.expectOne((r) => r.url === API), page([]));
    });

    it('shows "not found" for a missing itinerary or an invalid id', async () => {
      await harness.navigateByUrl('/itineraries/9');
      http.expectOne(`${API}/9`).flush(null, { status: 404, statusText: 'Not Found' });
      await stable();
      expect(el().querySelector('h1')?.textContent).toContain('Itinéraire introuvable');

      await harness.navigateByUrl('/itineraries/abc');
      await stable();
      expect(el().querySelector('h1')?.textContent).toContain('Itinéraire introuvable');
    });
  });
});
