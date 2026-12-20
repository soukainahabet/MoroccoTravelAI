import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../environments/environment';
import { page } from '../catalog/accommodations/accommodation.testing';
import { activity, restaurant } from '../catalog/shared/catalog.testing';
import { itinerary, step, target } from '../itineraries/itinerary.testing';
import { TripMeta } from './planner-meta';
import { legacyStep, legacyTrip } from './planner-meta.testing';
import PlannerForm from './planner-new/planner-form';
import PlannerView from './planner-view/planner-view';

const API = environment.apiBaseUrl;
const META: TripMeta = { profile: 'COUPLE', travellers: 2, budget: 3000, destinationId: 4, preferences: ['NATURE'] };
const PLANNER_FIELDS = { travelerProfile: 'COUPLE', travelerCount: 2, budget: 3000, mainDestinationId: 4, preferences: ['NATURE'] };
const destination = { id: 4, name: 'Essaouira', description: 'Ville du vent.', city: 'Essaouira', region: 'Marrakech-Safi', category: 'BEACH', imageUrl: null, latitude: 31.51, longitude: -9.77, createdAt: '', updatedAt: '' };

describe('Travel planner', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const el = () => harness.routeNativeElement!;
  const text = () => el().textContent!.replace(/\s+/g, ' ');
  const stable = () => harness.fixture.whenStable();
  const button = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim().startsWith(label))!;
  const type = (selector: string, value: string) => {
    const input = el().querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
  };
  const flush = (req: TestRequest, body: unknown) => req.flush(body as Parameters<TestRequest['flush']>[0]);
  const one = (url: string) => http.expectOne((r) => r.url === url);

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'planner/new', component: PlannerForm },
            { path: 'planner/:id', component: PlannerView },
            { path: 'planner/:id/edit', component: PlannerForm },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  describe('trip form', () => {
    it('creates a trip with profile, travellers, budget, destination, duration and preferences', async () => {
      await harness.navigateByUrl('/planner/new');
      flush(one(`${API}/destinations`), page([destination]));
      await stable();

      el().querySelectorAll<HTMLInputElement>('input[type="radio"]')[2].click(); // En famille
      await stable();
      button('Créer le programme').click();
      await stable();
      expect(el().querySelector('#planner-destination-error')?.textContent).toContain('La destination est obligatoire.');
      expect(el().querySelector('#planner-travellers-error')?.textContent).toContain('entre 2 et 20');
      http.expectNone(`${API}/itineraries`);

      type('#planner-travellers', '4');
      type('#planner-destination', el().querySelector<HTMLOptionElement>('#planner-destination option:nth-child(2)')!.value);
      type('#planner-start', '2027-04-03');
      type('#planner-days', '3');
      type('#planner-budget-input', '6000');
      button('Nature').click();
      button('Musée').click();
      await stable();
      expect(el().querySelector<HTMLInputElement>('#planner-title')?.value).toBe('Séjour à Essaouira');
      button('Créer le programme').click();
      await stable();

      const req = one(`${API}/itineraries`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body.title).toBe('Séjour à Essaouira');
      expect(req.request.body.startDate).toBe('2027-04-03');
      expect(req.request.body.endDate).toBe('2027-04-05');
      expect(req.request.body).toEqual({
        title: 'Séjour à Essaouira',
        description: null,
        startDate: '2027-04-03',
        endDate: '2027-04-05',
        travelerProfile: 'FAMILY',
        travelerCount: 4,
        budget: 6000,
        mainDestinationId: 4,
        preferences: ['NATURE', 'MUSEUM'],
      });
      flush(req, itinerary({ id: 12 }));
      await stable();
      expect(TestBed.inject(Router).url).toBe('/planner/12');
      http.match(() => true).forEach((r) => r.flush(null, { status: 404, statusText: 'Not Found' }));
    });

    it('edits a trip, keeping its notes and changing its length', async () => {
      await harness.navigateByUrl('/planner/12/edit');
      flush(one(`${API}/destinations`), page([destination]));
      flush(one(`${API}/itineraries/12`), itinerary({
        id: 12, startDate: '2027-04-03', endDate: '2027-04-05', description: 'Avec les enfants',
        travelerProfile: 'COUPLE', travelerCount: 2, budget: 3000, mainDestination: { id: 4, name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi' }, preferences: ['NATURE'],
      }));
      await stable();
      expect(el().querySelector<HTMLInputElement>('#planner-days')?.value).toBe('3');
      expect(el().querySelector<HTMLTextAreaElement>('#planner-description')?.value).toBe('Avec les enfants');

      type('#planner-days', '2');
      button('Enregistrer').click();
      await stable();
      const req = one(`${API}/itineraries/12`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body.endDate).toBe('2027-04-04');
      expect(req.request.body).toEqual({ title: 'Une semaine dans le Nord', description: 'Avec les enfants', startDate: '2027-04-03', endDate: '2027-04-04', ...PLANNER_FIELDS });
      req.flush({ status: 400, message: 'Des étapes sont en dehors des dates' }, { status: 400, statusText: 'Bad Request' });
      await stable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('Des étapes sont en dehors des dates');
    });

    it('reads a trip saved before V11 from its legacy block, and saves it in the typed fields', async () => {
      await harness.navigateByUrl('/planner/12/edit');
      flush(one(`${API}/destinations`), page([destination]));
      flush(one(`${API}/itineraries/12`), itinerary({ id: 12, startDate: '2027-04-03', endDate: '2027-04-05', description: legacyTrip('Avec les enfants', META) }));
      await stable();
      expect(el().querySelector<HTMLTextAreaElement>('#planner-description')?.value).toBe('Avec les enfants');
      expect(el().querySelector<HTMLInputElement>('#planner-budget-input')?.value).toBe('3000');

      button('Enregistrer').click();
      await stable();
      const req = one(`${API}/itineraries/12`);
      expect(req.request.body).toEqual({ title: 'Une semaine dans le Nord', description: 'Avec les enfants', startDate: '2027-04-03', endDate: '2027-04-05', ...PLANNER_FIELDS });
      flush(req, itinerary({ id: 12 }));
      await stable();
      http.match(() => true).forEach((r) => r.flush(null, { status: 404, statusText: 'Not Found' }));
    });
  });

  describe('programme', () => {
    // Price and coordinates come with the step (`TargetSummary`): no request per step.
    const lunch = step(1, 0, {
      visitDate: '2027-04-03',
      startTime: '12:30:00',
      mealType: 'LUNCH',
      target: target('RESTAURANT', 31, { name: 'Dar Yacout', city: 'Essaouira', price: 150, priceUnit: 'PER_PERSON', latitude: 31.51, longitude: -9.77 }),
      notes: 'Terrasse',
    });
    const walk = step(2, 1, {
      visitDate: '2027-04-03',
      startTime: '16:00:00',
      target: target('ACTIVITY', 40, { name: 'Balade à cheval', city: 'Essaouira', latitude: 31.49, longitude: -9.76 }),
      durationMinutes: 120,
    });
    const trip = (items = [lunch, walk]) =>
      itinerary({
        id: 12, title: 'Séjour à Essaouira', startDate: '2027-04-03', endDate: '2027-04-04', description: null, items,
        travelerProfile: 'COUPLE', travelerCount: 2, budget: 3000, mainDestination: { id: 4, name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi' }, preferences: ['NATURE'],
      });

    const open = async (value = trip()) => {
      await harness.navigateByUrl('/planner/12');
      flush(one(`${API}/itineraries/12`), value);
      await stable();
      flush(one(`${API}/destinations/4`), destination);
      const restaurants = one(`${API}/restaurants`);
      expect(restaurants.request.params.toString()).toBe('destinationId=4&page=0&size=6&sort=averagePrice,asc');
      flush(restaurants, page([restaurant(50, { name: 'Le Chalet', averagePrice: 220 })]));
      flush(one(`${API}/activities`), page([activity(60, { name: 'Kitesurf', activityCategory: 'NATURE', price: 400 }), activity(61, { name: 'Musée', activityCategory: 'MUSEUM' })]));
      await stable();
    };

    it('shows the day programme with times, meals, costs, unknown prices, distances and the budget', async () => {
      await open();
      expect(el().querySelector('h1')?.textContent).toContain('Séjour à Essaouira');
      expect(text()).toContain('En couple · 2 voyageurs');
      const steps = [...el().querySelectorAll('ol[aria-labelledby="day-title"] > li:not([aria-hidden])')].map((li) => li.textContent!.replace(/\s+/g, ' '));
      expect(steps[0]).toContain('12:30');
      expect(steps[0]).toContain('Restaurant · Déjeuner');
      expect(steps[0]).toContain('300 MAD (150 MAD prix moyen par personne × 2)');
      expect(steps[0]).toContain('Terrasse');
      expect(steps[1]).toContain('Prix non communiqué');
      expect(text()).toMatch(/↓ 2,\d km à vol d’oiseau/);

      expect(el().querySelector('[data-testid="budget-spent"]')?.textContent).toBe('300 MAD');
      expect(text()).toContain('Reste2 700 MAD');
      expect(text()).toContain('Repère par jour1 500 MAD');
      expect(text()).toContain('1 étape sans prix publié, non comptée.');
      // Suggestions: real restaurants, activities filtered on the preferences.
      expect(text()).toContain('Le Chalet');
      expect(text()).toContain('Kitesurf');
      expect(text()).not.toContain('Musée ·');
    });

    it('adds a suggested dinner on a chosen day, then sorts the day by time', async () => {
      await open();
      button('+ Dîner').click();
      await stable();
      expect(el().querySelector<HTMLInputElement>('#step-time')?.value).toBe('20:00');
      expect(el().querySelector<HTMLSelectElement>('#step-meal')?.value).toBe('DINNER');
      type('#step-time', '11:00');
      button('Ajouter au programme').click();
      const add = one(`${API}/itineraries/12/items`);
      expect(add.request.body.listingId).toBe(50);
      expect(add.request.body.visitDate).toBe('2027-04-03');
      expect(add.request.body).toEqual({ destinationId: null, listingId: 50, visitDate: '2027-04-03', startTime: '11:00', durationMinutes: null, mealType: 'DINNER', notes: null });
      const added = step(3, 2, {
        visitDate: '2027-04-03', startTime: '11:00:00', mealType: 'DINNER',
        target: target('RESTAURANT', 50, { name: 'Le Chalet', city: 'Essaouira', price: 220, priceUnit: 'PER_PERSON' }),
      });
      flush(add, trip([lunch, walk, added]));
      const order = one(`${API}/itineraries/12/items/order`);
      expect(order.request.body).toEqual({ itemIds: [3, 1, 2] });
      flush(order, trip([{ ...added, position: 0 }, { ...lunch, position: 1 }, { ...walk, position: 2 }]));
      await stable();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('« Le Chalet » ajouté au programme.');
      expect(el().querySelector('[data-testid="budget-spent"]')?.textContent).toBe('740 MAD');
    });

    it('moves a step to another day, reorders within a day and removes a step', async () => {
      await open();
      button('Modifier « Balade à cheval »').click();
      await stable();
      type('#step-day', '2027-04-04');
      button('Enregistrer').click();
      const update = one(`${API}/itineraries/12/items/2`);
      expect(update.request.body).toEqual({ destinationId: null, listingId: 40, visitDate: '2027-04-04', startTime: '16:00', durationMinutes: 120, mealType: null, notes: null });
      flush(update, trip([lunch, { ...walk, visitDate: '2027-04-04' }]));
      await stable();
      expect(el().querySelector('#day-title')?.textContent).toContain('Jour 2');

      button('Jour 1').click();
      await stable();
      button('Retirer « Dar Yacout »').click();
      const removal = one(`${API}/itineraries/12/items/1`);
      expect(removal.request.method).toBe('DELETE');
      flush(removal, trip([{ ...walk, visitDate: '2027-04-04', position: 0 }]));
      await stable();
      expect(text()).toContain('Journée libre pour le moment');
    });

    it('swaps two steps of the same day', async () => {
      await open();
      el().querySelector<HTMLButtonElement>('button[aria-label="Descendre « Dar Yacout »"]')!.click();
      const order = one(`${API}/itineraries/12/items/order`);
      expect(order.request.body).toEqual({ itemIds: [2, 1] });
      flush(order, trip([{ ...walk, position: 0 }, { ...lunch, position: 1 }]));
      await stable();
    });

    it('draws the located steps of the day on the map', async () => {
      await open();
      for (let i = 0; i < 20 && !el().querySelector('.mt-marker'); i++) {
        await new Promise((r) => setTimeout(r));
        await stable();
      }
      const markers = [...el().querySelectorAll('.mt-marker')];
      expect(markers.map((m) => m.textContent)).toEqual(['1', '2']);
      expect(markers[0].classList).toContain('mt-marker--restaurant');
      expect(el().querySelector('.leaflet-overlay-pane path')).toBeTruthy();
      expect(text()).toContain('2 étapes sur la carte');
    });

    it('shows a programme saved before V11 from its legacy blocks, and saves a step in the typed fields', async () => {
      const legacyLunch = step(1, 0, {
        visitDate: '2027-04-03',
        target: lunch.target,
        notes: legacyStep('Terrasse', { kind: 'restaurant', time: '12:30', meal: 'LUNCH' }),
      });
      await harness.navigateByUrl('/planner/12');
      flush(one(`${API}/itineraries/12`), itinerary({ id: 12, startDate: '2027-04-03', endDate: '2027-04-04', description: legacyTrip('', META), items: [legacyLunch] }));
      await stable();
      one(`${API}/destinations/4`).flush(null, { status: 500, statusText: 'Error' });
      flush(one(`${API}/restaurants`), page([]));
      flush(one(`${API}/activities`), page([]));
      await stable();
      const first = el().querySelector('ol[aria-labelledby="day-title"] > li')!.textContent!.replace(/\s+/g, ' ');
      expect(first).toContain('12:30');
      expect(first).toContain('Restaurant · Déjeuner');
      expect(first).toContain('Terrasse');
      expect(first).not.toContain('[mt]');
      expect(text()).toContain('Aucun restaurant référencé pour cette destination.');

      button('Modifier « Dar Yacout »').click();
      await stable();
      button('Enregistrer').click();
      const update = one(`${API}/itineraries/12/items/1`);
      expect(update.request.body).toEqual({ destinationId: null, listingId: 31, visitDate: '2027-04-03', startTime: '12:30', durationMinutes: null, mealType: 'LUNCH', notes: 'Terrasse' });
      flush(update, itinerary({ id: 12, startDate: '2027-04-03', endDate: '2027-04-04', description: legacyTrip('', META), items: [{ ...lunch, notes: 'Terrasse' }] }));
      await stable();

      await harness.navigateByUrl('/planner/abc');
      await stable();
      expect(el().querySelector('h1')?.textContent).toContain('Programme introuvable');
    });
  });
});
