import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { BudgetAmounts, BudgetBreakdown, ItineraryItem } from '../../core/api/itinerary';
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
const PLANNER_FIELDS = { travelerProfile: 'COUPLE', travelerCount: 2, budget: 3000, mainDestinationId: 4, preferences: ['NATURE'], currency: 'MAD', theme: null, standing: null, stopDestinationIds: [] };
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
  /** Selects an option by its visible label (theme and standing options use ngValue). */
  const choose = (selector: string, label: string) => {
    const select = el().querySelector<HTMLSelectElement>(selector)!;
    select.selectedIndex = [...select.options].findIndex((o) => o.textContent!.trim() === label);
    select.dispatchEvent(new Event('change'));
  };
  const selected = (selector: string) => el().querySelector<HTMLSelectElement>(selector)!.selectedOptions[0].textContent!.trim();
  const optionTexts = (selector: string) => [...el().querySelectorAll<HTMLOptionElement>(`${selector} option`)].map((o) => o.textContent!.trim());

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
        currency: 'MAD',
        theme: null,
        standing: null,
        stopDestinationIds: [], // always sent: no stop chosen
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

    it('limits a new trip to 14 days, with an explicit message', async () => {
      await harness.navigateByUrl('/planner/new');
      flush(one(`${API}/destinations`), page([destination]));
      await stable();
      expect(el().querySelector<HTMLInputElement>('#planner-days')?.max).toBe('14');

      type('#planner-destination', el().querySelector<HTMLOptionElement>('#planner-destination option:nth-child(2)')!.value);
      type('#planner-start', '2027-04-03');
      type('#planner-days', '15');
      button('Créer le programme').click();
      await stable();
      expect(el().querySelector('#planner-days-error')?.textContent).toContain('La durée doit être comprise entre 1 et 14 jours.');
      http.expectNone(`${API}/itineraries`);

      type('#planner-days', '14');
      await stable();
      expect(el().querySelector('#planner-days-error')).toBeNull();
      button('Créer le programme').click();
      await stable();
      const req = one(`${API}/itineraries`);
      expect(req.request.body).toEqual(expect.objectContaining({ startDate: '2027-04-03', endDate: '2027-04-16' }));
      flush(req, itinerary({ id: 12 }));
      await stable();
      http.match(() => true).forEach((r) => r.flush(null, { status: 404, statusText: 'Not Found' }));
    });

    it('keeps the length of a longer trip saved before while its dates are unchanged, as the server does', async () => {
      await harness.navigateByUrl('/planner/12/edit');
      flush(one(`${API}/destinations`), page([destination]));
      flush(one(`${API}/itineraries/12`), itinerary({
        id: 12, startDate: '2027-04-03', endDate: '2027-04-22', description: null,
        travelerProfile: 'COUPLE', travelerCount: 2, budget: 3000, mainDestination: { id: 4, name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi' }, preferences: ['NATURE'],
        theme: 'SAHARA_DESERT', standing: 'LUXURY_RIAD',
      }));
      await stable();
      expect(el().querySelector<HTMLInputElement>('#planner-days')?.value).toBe('20');

      type('#planner-start', '2027-04-04'); // new dates: the 14-day limit applies
      button('Enregistrer').click();
      await stable();
      expect(el().querySelector('#planner-days-error')?.textContent)
        .toContain('La durée doit être comprise entre 1 et 14 jours (ou rester de 20 jours avec la même date d’arrivée).');
      http.expectNone(`${API}/itineraries/12`);

      type('#planner-start', '2027-04-03'); // same dates again: kept
      type('#planner-title', 'Trois semaines');
      await stable();
      expect(el().querySelector('#planner-days-error')).toBeNull();
      button('Enregistrer').click();
      await stable();
      const req = one(`${API}/itineraries/12`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual(expect.objectContaining({ title: 'Trois semaines', startDate: '2027-04-03', endDate: '2027-04-22' }));
      // Theme and standing are pre-filled, then sent back unchanged (never cleared by an unrelated edit).
      expect(req.request.body).toEqual(expect.objectContaining({ theme: 'SAHARA_DESERT', standing: 'LUXURY_RIAD' }));
      // P1.c.4.c.4.1: the planner form now always sends the stops ([] here: the trip has none), no longer leaving them out.
      expect(req.request.body).toEqual(expect.objectContaining({ stopDestinationIds: [] }));
    });

    it('edits a trip in euros: budget shown and sent in euros, with the rate source', async () => {
      await harness.navigateByUrl('/planner/12/edit');
      flush(one(`${API}/destinations`), page([destination]));
      flush(one(`${API}/itineraries/12`), itinerary({
        id: 12, startDate: '2027-04-03', endDate: '2027-04-05', description: null,
        travelerProfile: 'COUPLE', travelerCount: 2, budget: 11039.72, mainDestination: { id: 4, name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi' }, preferences: ['NATURE'],
        currency: 'EUR', budgetAmount: 1000, budgetCurrency: 'EUR', exchangeRate: 0.090582, exchangeRateDate: '2026-12-20',
        theme: 'LUXURY_SPA', standing: null,
      }));
      await stable();
      // The server amount in euros is shown as is: nothing is converted in the browser.
      expect(el().querySelector<HTMLInputElement>('#planner-budget-input')?.value).toBe('1000');
      expect(el().querySelector<HTMLSelectElement>('#planner-currency')?.value).toBe('EUR');
      expect(el().querySelector('label[for="planner-budget-input"]')?.textContent).toContain('Budget total (EUR)');
      expect(el().querySelector('[data-testid="currency-hint"]')?.textContent).toContain('Rates By Exchange Rate API');

      type('#planner-currency', 'GBP');
      await stable();
      expect(el().querySelector('label[for="planner-budget-input"]')?.textContent).toContain('Budget total (GBP)');
      button('Enregistrer').click();
      await stable();
      const req = one(`${API}/itineraries/12`);
      expect(req.request.body.budget).toBe(1000);
      expect(req.request.body.currency).toBe('GBP');
      expect(req.request.body).toEqual(expect.objectContaining({ theme: 'LUXURY_SPA', standing: null }));
      req.flush(
        { status: 503, message: 'Taux de change indisponible pour le moment : réessayez plus tard ou choisissez le dirham (MAD)' },
        { status: 503, statusText: 'Service Unavailable' },
      );
      await stable();
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('Taux de change indisponible pour le moment');
    });

    it('offers the six currencies, MAD by default, without the rate notice', async () => {
      await harness.navigateByUrl('/planner/new');
      http.match(() => true).forEach((r) => r.flush(page([destination])));
      await stable();
      const options = [...el().querySelectorAll<HTMLOptionElement>('#planner-currency option')].map((o) => o.value);
      expect(options).toEqual(['MAD', 'EUR', 'USD', 'GBP', 'SAR', 'AED']);
      expect(el().querySelector<HTMLSelectElement>('#planner-currency')?.value).toBe('MAD');
      expect(el().querySelector('[data-testid="currency-hint"]')).toBeNull();
    });

    // --- P1.c.4.b.2 : thème et standing dans le formulaire --------------------------------------------------

    it('shows the theme and standing selectors with accessible labels and help, "Non précisé" by default', async () => {
      await harness.navigateByUrl('/planner/new');
      http.match(() => true).forEach((r) => r.flush(page([destination])));
      await stable();

      for (const [id, label] of [['planner-theme', 'Thème du voyage'], ['planner-standing', 'Standing de l’hébergement']]) {
        expect(el().querySelector(`label[for="${id}"]`)?.textContent).toContain(label);
        expect(selected(`#${id}`)).toBe('Non précisé');
        expect(el().querySelector(`#${id}`)!.getAttribute('aria-describedby')).toContain('planner-criteria-hint');
      }
      expect(el().querySelector('#planner-criteria-hint')?.textContent).toContain('Ces critères orientent le choix des services sans en exclure d’autres.');
      expect(el().querySelector('[data-testid="planner-standing-hint"]')).toBeNull();
      choose('#planner-standing', 'Standard');
      await stable();
      expect(el().querySelector('[data-testid="planner-standing-hint"]')?.textContent).toContain('Aucun critère d’hébergement particulier.');
      expect(el().querySelector('#planner-standing')!.getAttribute('aria-describedby')).toBe('planner-criteria-hint planner-standing-hint');
    });

    it('lists exactly the seven themes and the two standings', async () => {
      await harness.navigateByUrl('/planner/new');
      http.match(() => true).forEach((r) => r.flush(page([destination])));
      await stable();

      expect(optionTexts('#planner-theme')).toEqual(['Non précisé', 'Expérience complète', 'Histoire et patrimoine', 'Safari culinaire',
        'Culture et artisanat', 'Nature et randonnée', 'Sahara et désert', 'Luxe et spa']);
      expect(optionTexts('#planner-standing')).toEqual(['Non précisé', 'Standard', 'Riad de luxe']);
    });

    it('creates a trip with the chosen theme and standing', async () => {
      await harness.navigateByUrl('/planner/new');
      flush(one(`${API}/destinations`), page([destination]));
      await stable();
      type('#planner-destination', el().querySelector<HTMLOptionElement>('#planner-destination option:nth-child(2)')!.value);
      type('#planner-start', '2027-04-03');
      type('#planner-days', '2');
      choose('#planner-theme', 'Culture et artisanat');
      choose('#planner-standing', 'Standard');
      await stable();
      button('Créer le programme').click();
      await stable();

      const req = one(`${API}/itineraries`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(expect.objectContaining({ theme: 'CULTURE_CRAFT', standing: 'STANDARD', currency: 'MAD', endDate: '2027-04-04' }));
      flush(req, itinerary({ id: 12 }));
      await stable();
      http.match(() => true).forEach((r) => r.flush(null, { status: 404, statusText: 'Not Found' }));
    });

    const savedTrip = () => itinerary({
      id: 12, startDate: '2027-04-03', endDate: '2027-04-05', description: null,
      travelerProfile: 'COUPLE', travelerCount: 2, budget: 3000, mainDestination: { id: 4, name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi' }, preferences: ['NATURE'],
      theme: 'HISTORY_HERITAGE', standing: 'LUXURY_RIAD',
    });

    it('pre-fills the saved theme and standing and sends them back unchanged when only the title changes', async () => {
      await harness.navigateByUrl('/planner/12/edit');
      flush(one(`${API}/destinations`), page([destination]));
      flush(one(`${API}/itineraries/12`), savedTrip());
      await stable();
      expect(selected('#planner-theme')).toBe('Histoire et patrimoine');
      expect(selected('#planner-standing')).toBe('Riad de luxe');

      type('#planner-title', 'Patrimoine et riads');
      button('Enregistrer').click();
      await stable();
      const req = one(`${API}/itineraries/12`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ title: 'Patrimoine et riads', description: null, startDate: '2027-04-03', endDate: '2027-04-05',
        ...PLANNER_FIELDS, theme: 'HISTORY_HERITAGE', standing: 'LUXURY_RIAD' });
      flush(req, itinerary({ id: 12 }));
      await stable();
      http.match(() => true).forEach((r) => r.flush(null, { status: 404, statusText: 'Not Found' }));
    });

    it('changes the theme and clears the standing on purpose ("Non précisé" sends null)', async () => {
      await harness.navigateByUrl('/planner/12/edit');
      flush(one(`${API}/destinations`), page([destination]));
      flush(one(`${API}/itineraries/12`), savedTrip());
      await stable();

      choose('#planner-theme', 'Nature et randonnée');
      choose('#planner-standing', 'Non précisé');
      await stable();
      button('Enregistrer').click();
      await stable();
      const req = one(`${API}/itineraries/12`);
      expect(req.request.body.theme).toBe('NATURE_HIKING');
      expect(req.request.body).toHaveProperty('standing', null); // explicit null: the server clears it
      expect(req.request.body).toEqual(expect.objectContaining({ preferences: ['NATURE'], budget: 3000, currency: 'MAD' }));
      flush(req, itinerary({ id: 12 }));
      await stable();
      http.match(() => true).forEach((r) => r.flush(null, { status: 404, statusText: 'Not Found' }));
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

  describe('secondary destinations', () => {
    const place = (id: number, name: string, region: string) => ({ ...destination, id, name, city: name, region });
    const agadir = place(1, 'Agadir', 'Souss-Massa');
    const chefchaouen = place(2, 'Chefchaouen', 'Tanger-Tétouan-Al Hoceïma');
    const fes = place(3, 'Fès', 'Fès-Meknès');
    const merzouga = place(6, 'Merzouga', 'Drâa-Tafilalet');
    /** Catalog sorted by name, as the API returns it with `sort=name,asc`. */
    const catalog = [agadir, chefchaouen, destination, fes, merzouga];
    const summary = (d: { id: number; name: string; city: string; region: string }) => ({ id: d.id, name: d.name, city: d.city, region: d.region });

    const stopNames = () => [...el().querySelectorAll('[data-testid="stop-name"]')].map((n) => n.textContent!.trim());
    const stopOptions = () => optionTexts('#planner-stop-choice').slice(1).map((t) => t.split(' · ')[0]);
    const count = () => el().querySelector('[data-testid="stops-count"]')!.textContent!.trim();
    const notice = () => el().querySelector('[data-testid="stop-notice"]')!.textContent!.trim();
    const labelled = (label: string) => el().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
    const addStop = async (name: string) => {
      const select = el().querySelector<HTMLSelectElement>('#planner-stop-choice')!;
      select.selectedIndex = [...select.options].findIndex((o) => o.textContent!.trim().startsWith(`${name} ·`));
      select.dispatchEvent(new Event('change'));
      el().querySelector<HTMLButtonElement>('[data-testid="stop-add"]')!.click();
      await stable();
    };
    const openNew = async () => {
      await harness.navigateByUrl('/planner/new');
      flush(one(`${API}/destinations`), page(catalog));
      await stable();
    };
    /** Saved trip with Essaouira as main destination and stops given out of position order by the fixture. */
    const openSaved = async (stops = [{ position: 1, destination: summary(chefchaouen) }, { position: 0, destination: summary(fes) }]) => {
      await harness.navigateByUrl('/planner/12/edit');
      flush(one(`${API}/destinations`), page(catalog));
      flush(one(`${API}/itineraries/12`), itinerary({
        id: 12, startDate: '2027-04-03', endDate: '2027-04-05', description: null,
        travelerProfile: 'COUPLE', travelerCount: 2, budget: 3000, mainDestination: summary(destination), preferences: ['NATURE'], stops,
      }));
      await stable();
    };
    const save = async () => {
      button('Enregistrer').click();
      await stable();
      const req = one(`${API}/itineraries/12`);
      expect(req.request.method).toBe('PUT');
      return req;
    };
    afterEach(() => http.match(() => true).forEach((r) => r.flush(null, { status: 404, statusText: 'Not Found' })));

    it('shows an optional section with an empty state and the 0 / 10 counter', async () => {
      await openNew();
      const section = el().querySelector('[data-testid="planner-stops"]')!;
      expect(section.querySelector('legend')?.textContent).toContain('Destinations secondaires');
      expect(section.querySelector('legend')?.textContent).toContain('(facultatif)');
      expect(count()).toBe('0 / 10 étapes');
      expect(el().querySelector('[data-testid="stops-empty"]')?.textContent).toContain('Aucune destination secondaire');
      expect(el().querySelector('[data-testid="stops-list"]')).toBeNull();
      expect(stopOptions()).toEqual(['Agadir', 'Chefchaouen', 'Essaouira', 'Fès', 'Merzouga']);
      expect(el().querySelector('label[for="planner-stop-choice"]')?.textContent).toContain('Ajouter une destination');
    });

    it('adds the chosen destinations at the end, never offering one twice, and creates the trip with their ids in order', async () => {
      await openNew();
      choose('#planner-destination', 'Essaouira · Marrakech-Safi');
      type('#planner-start', '2027-04-03');
      await stable();
      await addStop('Merzouga');
      await addStop('Fès');
      expect(stopNames()).toEqual(['Merzouga', 'Fès']);
      expect(count()).toBe('2 / 10 étapes');
      expect(el().querySelector('[data-testid="stops-empty"]')).toBeNull();
      expect(notice()).toBe('« Fès » ajoutée aux destinations secondaires.');
      // Already chosen stops and the main destination are no longer offered.
      expect(stopOptions()).toEqual(['Agadir', 'Chefchaouen']);
      expect(el().querySelector<HTMLSelectElement>('#planner-stop-choice')!.selectedIndex).toBe(0);

      button('Créer le programme').click();
      await stable();
      const req = one(`${API}/itineraries`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(expect.objectContaining({ mainDestinationId: 4, stopDestinationIds: [6, 3] }));
      flush(req, itinerary({ id: 12 }));
      await stable();
    });

    it('never offers the main destination as a stop, and offers it again once another one is chosen', async () => {
      await openNew();
      choose('#planner-destination', 'Fès · Fès-Meknès');
      await stable();
      expect(stopOptions()).toEqual(['Agadir', 'Chefchaouen', 'Essaouira', 'Merzouga']);
      choose('#planner-destination', 'Agadir · Souss-Massa');
      await stable();
      expect(stopOptions()).toEqual(['Chefchaouen', 'Essaouira', 'Fès', 'Merzouga']);
    });

    it('removes only the chosen stop and keeps the order of the others', async () => {
      await openNew();
      await addStop('Merzouga');
      await addStop('Agadir');
      await addStop('Fès');
      labelled('Retirer Agadir').click();
      await stable();
      expect(stopNames()).toEqual(['Merzouga', 'Fès']);
      expect(count()).toBe('2 / 10 étapes');
      expect(notice()).toBe('« Agadir » retirée des destinations secondaires.');
      expect(stopOptions()).toContain('Agadir'); // can be added again
    });

    it('moves a stop up or down, without any automatic sort, and disables impossible moves', async () => {
      await openSaved([
        { position: 0, destination: summary(merzouga) },
        { position: 1, destination: summary(agadir) },
        { position: 2, destination: summary(fes) },
      ]);
      expect(labelled('Monter Merzouga').disabled).toBe(true);
      expect(labelled('Descendre Fès').disabled).toBe(true);
      expect(labelled('Descendre Merzouga').disabled).toBe(false);
      expect(labelled('Monter Fès').disabled).toBe(false);

      labelled('Monter Fès').click();
      await stable();
      expect(stopNames()).toEqual(['Merzouga', 'Fès', 'Agadir']);
      expect(notice()).toBe('« Fès » est maintenant en position 2.');
      labelled('Descendre Merzouga').click();
      await stable();
      expect(stopNames()).toEqual(['Fès', 'Merzouga', 'Agadir']);
      expect(labelled('Monter Fès').disabled).toBe(true);
      expect(labelled('Descendre Agadir').disabled).toBe(true);

      const req = await save();
      expect(req.request.body.stopDestinationIds).toEqual([3, 6, 1]); // the first one is position 0 on the server
    });

    it('stops at 10 destinations with an explicit message', async () => {
      const many = Array.from({ length: 12 }, (_, i) => place(100 + i, `Ville ${String(i).padStart(2, '0')}`, 'Région'));
      await harness.navigateByUrl('/planner/new');
      flush(one(`${API}/destinations`), page(many));
      await stable();
      for (let i = 0; i < 10; i++) await addStop(`Ville ${String(i).padStart(2, '0')}`);
      expect(stopNames().length).toBe(10);
      expect(count()).toBe('10 / 10 étapes');
      expect(el().querySelector<HTMLButtonElement>('[data-testid="stop-add"]')!.disabled).toBe(true);
      expect(el().querySelector('[data-testid="stops-full"]')?.textContent).toContain('Limite atteinte : 10 destinations secondaires au plus');

      labelled('Retirer Ville 03').click();
      await stable();
      expect(el().querySelector<HTMLButtonElement>('[data-testid="stop-add"]')!.disabled).toBe(false);
      expect(el().querySelector('[data-testid="stops-full"]')).toBeNull();
    });

    it('removes a stop chosen as the main destination, with a notice, and keeps the other stops', async () => {
      await openSaved();
      expect(stopNames()).toEqual(['Fès', 'Chefchaouen']);
      choose('#planner-destination', 'Fès · Fès-Meknès');
      await stable();
      expect(stopNames()).toEqual(['Chefchaouen']);
      expect(notice()).toBe('« Fès » est maintenant la destination principale : elle a été retirée des destinations secondaires.');
      expect(el().querySelector('[data-testid="stop-notice"]')?.getAttribute('aria-live')).toBe('polite');

      const req = await save();
      expect(req.request.body).toEqual(expect.objectContaining({ mainDestinationId: 3, stopDestinationIds: [2] }));
    });

    it('pre-fills the saved stops in their position order and sends them back unchanged when other fields change', async () => {
      await openSaved();
      expect(stopNames()).toEqual(['Fès', 'Chefchaouen']); // positions 0 then 1, whatever the order of the array
      expect(count()).toBe('2 / 10 étapes');
      expect(stopOptions()).toEqual(['Agadir', 'Merzouga']);

      type('#planner-budget-input', '4500');
      type('#planner-days', '2');
      choose('#planner-theme', 'Nature et randonnée');
      choose('#planner-standing', 'Riad de luxe');
      await stable();
      const req = await save();
      expect(req.request.body).toEqual(expect.objectContaining({
        budget: 4500, endDate: '2027-04-04', theme: 'NATURE_HIKING', standing: 'LUXURY_RIAD', stopDestinationIds: [3, 2],
      }));
    });

    it('sends an empty list when every stop is removed, so the server removes them', async () => {
      await openSaved();
      labelled('Retirer Fès').click();
      await stable();
      labelled('Retirer Chefchaouen').click();
      await stable();
      expect(el().querySelector('[data-testid="stops-empty"]')).not.toBeNull();
      const req = await save();
      expect(req.request.body).toHaveProperty('stopDestinationIds', []);
    });

    it('reads every page of destinations for the selects (100 per page)', async () => {
      await harness.navigateByUrl('/planner/new');
      const first = http.expectOne((r) => r.url === `${API}/destinations` && r.params.get('page') === '0');
      expect(first.request.params.get('size')).toBe('100');
      expect(first.request.params.get('sort')).toBe('name,asc');
      flush(first, page([agadir, chefchaouen], 0, 150, 100));
      const second = http.expectOne((r) => r.url === `${API}/destinations` && r.params.get('page') === '1');
      flush(second, page([fes, merzouga], 1, 150, 100));
      await stable();
      expect(stopOptions()).toEqual(['Agadir', 'Chefchaouen', 'Fès', 'Merzouga']);
      expect(optionTexts('#planner-destination')).toContain('Merzouga · Drâa-Tafilalet');
      expect(el().querySelector('[data-testid="destinations-truncated"]')).toBeNull();
    });

    it('reads at most 10 pages and says when the catalog is larger', async () => {
      await harness.navigateByUrl('/planner/new');
      flush(http.expectOne((r) => r.params.get('page') === '0'), page([agadir], 0, 1500, 100));
      const others = http.match((r) => r.url === `${API}/destinations`);
      expect(others.map((r) => r.request.params.get('page'))).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
      others.forEach((r, i) => flush(r, page(i === 0 ? [fes] : [], i + 1, 1500, 100)));
      await stable();
      expect(stopOptions()).toEqual(['Agadir', 'Fès']);
      expect(el().querySelector('[data-testid="destinations-truncated"]')?.textContent).toContain('Seules les 2 premières destinations');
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
      // Costs as computed by the server (BudgetCalculator): the view only displays them.
      costCategory: 'FOOD',
      estimatedCost: 300,
      unitPrice: 150,
      priceUnknown: false,
    });
    const walk = step(2, 1, {
      visitDate: '2027-04-03',
      startTime: '16:00:00',
      target: target('ACTIVITY', 40, { name: 'Balade à cheval', city: 'Essaouira', latitude: 31.49, longitude: -9.76 }),
      durationMinutes: 120,
      costCategory: 'TRANSPORT_AND_VISITS',
      estimatedCost: null,
      priceUnknown: true,
    });
    const amounts = (accommodation: number, food: number, transportAndVisits: number): BudgetAmounts => ({
      accommodation,
      food,
      transportAndVisits,
      total: accommodation + food + transportAndVisits,
    });
    /** Budget of the trip as the server sends it: 3 000 MAD, 2 days, 1 night, the lunch (300) estimated. */
    const serverBudget = (overrides: Partial<BudgetBreakdown> = {}): BudgetBreakdown => ({
      currency: 'MAD',
      budget: 3000,
      estimatedSpent: 300,
      remaining: 2700,
      overBudget: false,
      complete: false,
      unknownPriceCount: 1,
      travelers: 2,
      dayCount: 2,
      nightCount: 1,
      dailyAverage: 1500,
      envelopes: [
        { category: 'ACCOMMODATION', sharePercent: 40, planned: 1200, estimated: 0, remaining: 1200, over: false, includesTransportProvision: false },
        { category: 'FOOD', sharePercent: 30, planned: 900, estimated: 300, remaining: 600, over: false, includesTransportProvision: false },
        { category: 'TRANSPORT_AND_VISITS', sharePercent: 30, planned: 900, estimated: 0, remaining: 900, over: false, includesTransportProvision: true },
      ],
      daily: [
        { dayNumber: 1, date: '2027-04-03', planned: amounts(1200, 450, 450), estimated: amounts(0, 300, 0), over: false },
        { dayNumber: 2, date: '2027-04-04', planned: amounts(0, 450, 450), estimated: amounts(0, 0, 0), over: false },
      ],
      unscheduled: null,
      warnings: ['1 prix non publié : l’estimation est incomplète.', 'Aucun hébergement daté : la nuit du séjour n’est pas estimée.'],
      ...overrides,
    });
    const trip = (items = [lunch, walk], budgetBreakdown: BudgetBreakdown | null = serverBudget()) =>
      itinerary({
        id: 12, title: 'Séjour à Essaouira', startDate: '2027-04-03', endDate: '2027-04-04', description: null, items,
        travelerProfile: 'COUPLE', travelerCount: 2, budget: 3000, mainDestination: { id: 4, name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi' }, preferences: ['NATURE'],
        budgetBreakdown,
      });

    const stepNames = () => [...el().querySelectorAll('ol[aria-labelledby="day-title"] h3')].map((h) => h.textContent!.trim());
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

    // --- P1.c.4.b.1 : thème et standing dans le résumé ------------------------------------------------------

    it('shows the theme and standing chips with their labels, and none when they are not chosen', async () => {
      await open({ ...trip(), theme: 'HISTORY_HERITAGE', standing: 'LUXURY_RIAD' });
      expect(el().querySelector('[data-testid="trip-theme"]')?.textContent?.trim()).toBe('Thème : Histoire et patrimoine');
      expect(el().querySelector('[data-testid="trip-standing"]')?.textContent?.trim()).toBe('Standing : Riad de luxe');
      expect(el().querySelector('[data-testid="trip-theme"]')!.classList).toContain('chip');
      expect(text()).not.toContain('HISTORY_HERITAGE');
      expect(text()).not.toContain('LUXURY_RIAD');
      expect(text()).toContain('En couple · 2 voyageurs'); // the rest of the summary is unchanged
    });

    it('shows no chip for a trip without theme nor standing', async () => {
      await open();
      expect(el().querySelector('[data-testid="trip-theme"]')).toBeNull();
      expect(el().querySelector('[data-testid="trip-standing"]')).toBeNull();
      expect(text()).not.toContain('Thème :');
      expect(text()).not.toContain('Standing :');
    });

    it('shows only the chip that is set', async () => {
      await open({ ...trip(), theme: null, standing: 'STANDARD' });
      expect(el().querySelector('[data-testid="trip-theme"]')).toBeNull();
      expect(el().querySelector('[data-testid="trip-standing"]')?.textContent?.trim()).toBe('Standing : Standard');
    });

    // --- P1.c.4.c.4.2 : destinations du voyage --------------------------------------------------------------

    const place = (id: number, name: string) => ({ id, name, city: name, region: 'Région' });
    const destinationsSection = () => el().querySelector('[data-testid="trip-destinations"]');
    const shownStops = () => [...el().querySelectorAll('[data-testid="trip-stop"]')].map((li) => li.textContent!.trim());

    it('shows the main destination first, then the stops numbered in their visiting order', async () => {
      await open({ ...trip(), stops: [{ position: 0, destination: place(3, 'Fès') }, { position: 1, destination: place(6, 'Merzouga') }] });
      const section = destinationsSection()!;
      expect(section.querySelector('h2')?.textContent?.trim()).toBe('Destinations du voyage');
      expect(section.getAttribute('aria-labelledby')).toBe('trip-destinations-title');
      expect(el().querySelector('[data-testid="trip-main-destination"]')?.textContent?.replace(/\s+/g, ' ').trim())
        .toBe('Destination principale : Essaouira');
      expect(section.textContent!.indexOf('Essaouira')).toBeLessThan(section.textContent!.indexOf('Fès'));
      expect(shownStops()).toEqual(['1. Fès', '2. Merzouga']);
      expect(section.querySelector('ol')?.getAttribute('aria-labelledby')).toBe('trip-stops-label');
      expect(section.querySelectorAll('button, a')).toHaveLength(0); // managed in the form only
    });

    it('orders the stops by position (not by name nor by array order, gaps allowed), without changing the API data', async () => {
      const stops = [
        { position: 7, destination: place(1, 'Agadir') },
        { position: 0, destination: place(9, 'Tanger') },
        { position: 3, destination: place(3, 'Fès') },
        { position: 4, destination: place(6, 'Merzouga') },
        { position: 2, destination: place(2, 'Chefchaouen') },
      ];
      const received = { ...trip(), stops };
      const before = JSON.parse(JSON.stringify(stops));
      await open(received);
      expect(shownStops()).toEqual(['1. Tanger', '2. Chefchaouen', '3. Fès', '4. Merzouga', '5. Agadir']);
      expect(received.stops).toBe(stops); // same array, same order: the view sorts a copy
      expect(stops).toEqual(before);
    });

    it('shows no destinations section when the trip has no stop', async () => {
      await open({ ...trip(), stops: [] });
      expect(destinationsSection()).toBeNull();
      expect(text()).not.toContain('Destinations du voyage');
      expect(text()).toContain('Séjour à Essaouira'); // the rest of the summary is shown
    });

    it('shows no destinations section for a trip saved without the stops property (before V12)', async () => {
      const legacy = trip();
      expect(legacy).not.toHaveProperty('stops');
      await open(legacy);
      expect(destinationsSection()).toBeNull();
      expect(el().querySelector('[data-testid="trip-stop"]')).toBeNull();
    });

    // --- P1.c.4.c.4.3.a : ville des suggestions et de la recherche ---------------------------------------------

    const placeOptions = () => [...el().querySelectorAll<HTMLOptionElement>('#planner-place option')].map((o) => o.textContent!.trim());
    const chip = () => [...el().querySelectorAll('li.chip')].find((li) => li.textContent!.includes('📍'))?.textContent?.trim() ?? null;
    const headings = () => [el().querySelector('#meals-title')?.textContent?.trim(), el().querySelector('#activities-title')?.textContent?.trim()];
    const multiCity = () => ({ ...trip(), stops: [{ position: 4, destination: place(3, 'Fès') }, { position: 1, destination: place(9, 'Tanger') }] });
    /** Answers the suggestion requests of one city, checking that both target it. */
    const suggestionsOf = async (id: number, restaurantName: string, activityName: string) => {
      const restaurants = one(`${API}/restaurants`);
      const activities = one(`${API}/activities`);
      expect(restaurants.request.params.get('destinationId')).toBe(String(id));
      expect(activities.request.params.get('destinationId')).toBe(String(id));
      flush(restaurants, page([restaurant(70 + id, { name: restaurantName })]));
      flush(activities, page([activity(80 + id, { name: activityName, activityCategory: 'NATURE' })]));
      await stable();
    };

    it('keeps the historical behaviour for a trip with its main destination only: no city select, suggestions there', async () => {
      await open(); // restaurants and activities requested with destinationId=4
      expect(el().querySelector('#planner-place')).toBeNull();
      expect(el().querySelector('[data-testid="place-picker"]')).toBeNull();
      expect(headings()).toEqual(['Repas : restaurants à Essaouira', 'Activités à Essaouira selon vos préférences']);
      expect(text()).toContain('Le Chalet');
      // Only restaurants and activities are suggested: no accommodation nor event request.
      http.expectNone(`${API}/accommodations`);
      http.expectNone(`${API}/events`);
    });

    it('offers the main destination first, then the stops in visiting order, the main destination being chosen', async () => {
      await open(multiCity());
      expect(el().querySelector('label[for="planner-place"]')?.textContent?.trim()).toBe('Ville');
      expect(placeOptions()).toEqual(['Essaouira (destination principale)', 'Tanger (étape)', 'Fès (étape)']);
      expect(selected('#planner-place')).toBe('Essaouira (destination principale)');
      expect(el().querySelector('#planner-place')?.getAttribute('aria-describedby')).toBe('planner-place-hint');
      expect(headings()[0]).toBe('Repas : restaurants à Essaouira');
    });

    it('shows the suggestions of the chosen stop only, and searches its catalog, without changing the main destination', async () => {
      await open(multiCity());
      choose('#planner-place', 'Fès (étape)');
      await stable();
      await suggestionsOf(3, 'Café Clock', 'Randonnée Zalagh');
      expect(headings()).toEqual(['Repas : restaurants à Fès', 'Activités à Fès selon vos préférences']);
      expect(text()).toContain('Café Clock');
      expect(text()).toContain('Randonnée Zalagh');
      expect(text()).not.toContain('Le Chalet'); // the suggestions of the main destination are gone
      http.expectNone((r) => r.url.startsWith(`${API}/destinations`)); // the main destination is not reloaded
      // The main destination chip and the destinations of the trip are unchanged.
      expect(chip()).toBe('📍 Essaouira');
      expect(el().querySelector('[data-testid="trip-main-destination"]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Destination principale : Essaouira');
      expect(shownStops()).toEqual(['1. Tanger', '2. Fès']);

      // Same city for the step editor: its catalog search is limited to Fès.
      button('Ajouter une étape').click();
      await stable();
      expect(el().querySelector('[data-testid="picker-hint"]')?.textContent).toContain('Recherche dans le catalogue de Fès');
      button('Restaurant').click();
      button('Rechercher').click();
      await stable();
      const search = one(`${API}/restaurants`);
      expect(search.request.params.get('destinationId')).toBe('3');
      flush(search, page([]));
      await stable();
    });

    it('cancels the suggestions of a previous city when the city changes quickly', async () => {
      await open(multiCity());
      choose('#planner-place', 'Fès (étape)');
      await stable();
      const late = [one(`${API}/restaurants`), one(`${API}/activities`)];
      choose('#planner-place', 'Tanger (étape)');
      await stable();
      expect(late.every((r) => r.cancelled)).toBe(true); // a late answer for Fès can no longer arrive
      await suggestionsOf(9, 'Le Saveur du Poisson', 'Cap Spartel');
      expect(headings()[0]).toBe('Repas : restaurants à Tanger');
      expect(text()).toContain('Le Saveur du Poisson');
      expect(text()).not.toContain('Café Clock');
    });

    // --- P1.c.4.c.4.3.b : recherche de l'éditeur et changement de ville ------------------------------------

    it('clears the catalog results of the editor when the city changes, and searches the new city on demand', async () => {
      await open(multiCity());
      button('Ajouter une étape').click();
      await stable();
      button('Restaurant').click();
      button('Rechercher').click();
      await stable();
      const first = one(`${API}/restaurants`);
      expect(first.request.params.get('destinationId')).toBe('4');
      flush(first, page([restaurant(50, { name: 'Le Chalet' })]));
      await stable();
      expect(el().querySelector('[data-testid="picker-city-changed"]')).toBeNull();
      expect(button('Choisir')?.textContent).toContain('Le Chalet'); // « Choisir » + its hidden name

      choose('#planner-place', 'Fès (étape)');
      await stable();
      await suggestionsOf(3, 'Café Clock', 'Randonnée Zalagh');
      // Nothing of Essaouira can be chosen any more in the editor.
      const editor = el().querySelector('section[aria-labelledby="planner-editor-title"]')!;
      expect([...editor.querySelectorAll('button')].some((b) => b.textContent!.trim().startsWith('Choisir'))).toBe(false);
      expect(editor.textContent).not.toContain('Le Chalet');
      expect(el().querySelector('[data-testid="picker-city-changed"]')?.textContent?.trim()).toBe('La ville a changé : relancez la recherche.');
      expect(el().querySelector('[data-testid="picker-hint"]')?.textContent).toContain('Recherche dans le catalogue de Fès');
      http.expectNone(`${API}/restaurants`); // no automatic search

      button('Rechercher').click();
      await stable();
      const second = one(`${API}/restaurants`);
      expect(second.request.params.get('destinationId')).toBe('3');
      flush(second, page([])); // a city without results
      await stable();
      expect(editor.textContent).toContain('Aucun résultat');
      expect(editor.textContent).not.toContain('Le Chalet');
    });

    it('starts the editor search afresh when the editor is closed and opened again', async () => {
      await open(multiCity());
      button('Ajouter une étape').click();
      await stable();
      button('Restaurant').click();
      button('Rechercher').click();
      await stable();
      const pending = one(`${API}/restaurants`);
      button('Annuler').click();
      await stable();
      expect(pending.cancelled).toBe(true); // the search of the closed editor is cancelled

      button('Ajouter une étape').click();
      await stable();
      const editor = el().querySelector('section[aria-labelledby="planner-editor-title"]')!;
      expect(editor.querySelector('[data-testid="picker-city-changed"]')).toBeNull();
      expect(editor.textContent).not.toContain('Recherche…');
      expect([...editor.querySelectorAll('button[aria-pressed="true"]')].map((b) => b.textContent!.trim())).toEqual(['Destination']);
    });

    it('uses the first stop when the trip has no main destination, never the whole catalog', async () => {
      await harness.navigateByUrl('/planner/12');
      flush(one(`${API}/itineraries/12`), { ...trip(), mainDestination: null, stops: [{ position: 0, destination: place(9, 'Tanger') }, { position: 1, destination: place(3, 'Fès') }] });
      await stable();
      http.expectNone((r) => r.url.startsWith(`${API}/destinations`));
      await suggestionsOf(9, 'Le Saveur du Poisson', 'Cap Spartel');
      expect(placeOptions()).toEqual(['Tanger (étape)', 'Fès (étape)']);
      expect(selected('#planner-place')).toBe('Tanger (étape)');
      expect(headings()[0]).toBe('Repas : restaurants à Tanger');
      expect(chip()).toBeNull(); // no main destination is invented
    });

    it('goes back to the default city when the chosen stop is no longer in the trip', async () => {
      await open(multiCity());
      choose('#planner-place', 'Fès (étape)');
      await stable();
      await suggestionsOf(3, 'Café Clock', 'Randonnée Zalagh');

      // The trip returned by the server no longer has Fès (stops changed meanwhile, in the trip form).
      button('Retirer « Dar Yacout »').click();
      const removal = one(`${API}/itineraries/12/items/1`);
      flush(removal, { ...trip([walk]), stops: [{ position: 0, destination: place(9, 'Tanger') }] });
      await stable();
      await suggestionsOf(4, 'Le Chalet', 'Kitesurf');
      expect(placeOptions()).toEqual(['Essaouira (destination principale)', 'Tanger (étape)']);
      expect(selected('#planner-place')).toBe('Essaouira (destination principale)');
      expect(headings()[0]).toBe('Repas : restaurants à Essaouira');
      expect(chip()).toBe('📍 Essaouira');
    });

    it('shows the stops without inventing a main destination when none is known', async () => {
      await harness.navigateByUrl('/planner/12');
      flush(one(`${API}/itineraries/12`), { ...trip(), mainDestination: null, stops: [{ position: 0, destination: place(3, 'Fès') }] });
      await stable();
      http.expectNone(`${API}/destinations/4`); // nothing to load: no name is guessed
      http.match(() => true).forEach((r) => r.flush(page([])));
      await stable();
      expect(el().querySelector('[data-testid="trip-main-destination"]')).toBeNull();
      expect(shownStops()).toEqual(['1. Fès']);
    });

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

      // Budget: displayed as computed by the server, nothing recomputed.
      expect(el().querySelector('[data-testid="budget-total"]')?.textContent?.replace(/\s+/g, ' ')).toBe('3 000 MAD');
      expect(el().querySelector('[data-testid="budget-spent"]')?.textContent).toBe('300 MAD');
      expect(text()).toContain('Reste (au plus)2 700 MAD');
      expect(text()).toContain('Budget quotidien1 500 MAD');
      const envelopes = [...el().querySelectorAll('[data-testid="budget-envelope"]')].map((li) => li.textContent!.replace(/\s+/g, ' '));
      expect(envelopes).toHaveLength(3);
      expect(envelopes[0]).toContain('Hébergement (40 %) : 0 MAD / 1 200 MAD');
      expect(envelopes[0]).toContain('Reste 1 200 MAD');
      expect(envelopes[1]).toContain('Restauration (30 %) : 300 MAD / 900 MAD');
      expect(envelopes[1]).toContain('Reste 600 MAD');
      expect(envelopes[2]).toContain('Transport et visites (30 %) : 0 MAD / 900 MAD');
      expect(envelopes[2]).toContain('Dont transport : non estimé (aucune donnée de transport au catalogue)');
      expect(text()).toContain('1 prix non publié : l’estimation est incomplète.');
      expect(text()).toContain('Aucun hébergement daté : la nuit du séjour n’est pas estimée.');
      expect(text()).toContain('prix non multiplié par le nombre de voyageurs');
      expect(el().querySelector('[data-testid="day-budget"]')?.textContent?.replace(/\s+/g, ' ')).toContain(
        'Dépenses estimées : 300 MAD / budget du jour 2 100 MAD · 1 prix non publié',
      );
      // Suggestions: real restaurants, activities filtered on the preferences.
      expect(text()).toContain('Le Chalet');
      expect(text()).toContain('Kitesurf');
      expect(text()).not.toContain('Musée ·');
    });

    it('shows an envelope overrun, a global overrun and a day overrun as sent by the server', async () => {
      await open(
        trip([lunch, walk], serverBudget({
          estimatedSpent: 3200,
          remaining: -200,
          overBudget: true,
          complete: true,
          unknownPriceCount: 0,
          envelopes: [
            { category: 'ACCOMMODATION', sharePercent: 40, planned: 1200, estimated: 1100, remaining: 100, over: false, includesTransportProvision: false },
            { category: 'FOOD', sharePercent: 30, planned: 900, estimated: 1000, remaining: -100, over: true, includesTransportProvision: false },
            { category: 'TRANSPORT_AND_VISITS', sharePercent: 30, planned: 900, estimated: 1100, remaining: -200, over: true, includesTransportProvision: true },
          ],
          daily: [
            { dayNumber: 1, date: '2027-04-03', planned: amounts(1200, 450, 450), estimated: amounts(1100, 1000, 1100), over: true },
            { dayNumber: 2, date: '2027-04-04', planned: amounts(0, 450, 450), estimated: amounts(0, 0, 0), over: false },
          ],
          warnings: [],
        })),
      );
      expect(text()).toContain('Dépassement200 MAD');
      expect(text()).not.toContain('Reste (au plus)');
      const envelopes = [...el().querySelectorAll('[data-testid="budget-envelope"]')].map((li) => li.textContent!.replace(/\s+/g, ' '));
      expect(envelopes[0]).toContain('Reste 100 MAD');
      expect(envelopes[1]).toContain('Dépassement de 100 MAD');
      expect(envelopes[2]).toContain('Dépassement de 200 MAD');
      expect(el().querySelector('[data-testid="day-budget"]')?.textContent).toContain('Dépassement');
    });

    it('shows the accommodation nights counted by the server', async () => {
      const stay = step(5, 2, {
        visitDate: '2027-04-03',
        target: target('ACCOMMODATION', 70, { name: 'Riad Mogador', city: 'Essaouira', price: 900, priceUnit: 'PER_NIGHT' }),
        costCategory: 'ACCOMMODATION', estimatedCost: 900, unitPrice: 900, nightsCounted: 1, priceUnknown: false,
      });
      const lastDay = step(6, 3, {
        visitDate: '2027-04-04',
        target: target('ACCOMMODATION', 71, { name: 'Hôtel du Port', city: 'Essaouira', price: 500, priceUnit: 'PER_NIGHT' }),
        costCategory: 'ACCOMMODATION', estimatedCost: 0, unitPrice: 500, nightsCounted: 0, priceUnknown: false,
      });
      await open(trip([lunch, walk, stay, lastDay]));
      expect(text()).toContain('900 MAD (1 nuit × 900 MAD)');
      button('Jour 2').click();
      await stable();
      expect(text()).toContain('0 MAD (aucune nuit comptée)');
    });

    it('shows a trip in euros with the amounts of the server and the frozen rate with its source', async () => {
      const inEuros = (st: typeof lunch, unitPrice: number | null, estimatedCost: number | null) => ({ ...st, unitPrice, estimatedCost });
      await open({
        ...trip([inEuros(lunch, 13.59, 27.18), walk], serverBudget({
          currency: 'EUR',
          budget: 271.75,
          estimatedSpent: 27.18,
          remaining: 244.57,
          dailyAverage: 135.88,
          envelopes: [
            { category: 'ACCOMMODATION', sharePercent: 40, planned: 108.7, estimated: 0, remaining: 108.7, over: false, includesTransportProvision: false },
            { category: 'FOOD', sharePercent: 30, planned: 81.53, estimated: 27.18, remaining: 54.35, over: false, includesTransportProvision: false },
            { category: 'TRANSPORT_AND_VISITS', sharePercent: 30, planned: 81.52, estimated: 0, remaining: 81.52, over: false, includesTransportProvision: true },
          ],
          daily: [
            { dayNumber: 1, date: '2027-04-03', planned: amounts(108.7, 40.76, 40.76), estimated: amounts(0, 27.18, 0), over: false },
            { dayNumber: 2, date: '2027-04-04', planned: amounts(0, 40.77, 40.76), estimated: amounts(0, 0, 0), over: false },
          ],
        })),
        currency: 'EUR', budgetAmount: 271.75, budgetCurrency: 'EUR',
        exchangeRate: 0.090582, exchangeRateDate: '2026-12-20', exchangeRateSource: 'ExchangeRate-API (open.er-api.com)',
      });
      const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ');
      expect(norm(el().querySelector('[data-testid="budget-total"]')?.textContent)).toBe('271,75 EUR');
      expect(norm(el().querySelector('[data-testid="budget-spent"]')?.textContent)).toBe('27,18 EUR');
      expect(text()).toContain('Restauration (30 %) : 27,18 EUR / 81,53 EUR');
      const exchange = norm(el().querySelector('[data-testid="budget-exchange"]')?.textContent);
      expect(exchange).toContain('1 MAD = 0,090582 EUR, taux du 20 décembre 2026');
      expect(exchange).toContain('Rates By Exchange Rate API');
      expect(el().querySelector('[data-testid="budget-exchange"] a')?.getAttribute('href')).toBe('https://www.exchangerate-api.com');
      // The step shows the server cost and unit price in euros; the catalog price in MAD (150) is not used.
      expect(text()).toContain('27,18 EUR (13,59 EUR prix moyen par personne × 2)');
      // Suggestions come from the catalog: still in MAD.
      expect(text()).toContain('220 MAD');
    });

    it('without a budget, shows the estimated spending only', async () => {
      await open(
        trip([lunch, walk], serverBudget({
          budget: null,
          remaining: null,
          dailyAverage: null,
          envelopes: serverBudget().envelopes.map((e) => ({ ...e, planned: null, remaining: null })),
          daily: serverBudget().daily.map((d) => ({ ...d, planned: null })),
        })),
      );
      expect(el().querySelector('[data-testid="budget-total"]')?.textContent).toBe('Non renseigné');
      expect(el().querySelector('[data-testid="budget-remaining"]')).toBeNull();
      expect(el().querySelector('[data-testid="budget-daily"]')).toBeNull();
      expect(text()).not.toContain('budget du jour');
      const food = [...el().querySelectorAll('[data-testid="budget-envelope"]')][1].textContent!.replace(/\s+/g, ' ');
      expect(food).toContain('Restauration (30 %) : 300 MAD');
      expect(food).not.toContain('/');
      expect(food).not.toContain('Reste');
    });

    it('says when the server gives no budget detail, without computing one', async () => {
      await open(trip([lunch, walk], null));
      expect(text()).toContain('Budget global : 3 000 MAD. Le détail du budget n’est pas disponible sur le serveur pour le moment.');
      expect(el().querySelector('[data-testid="budget-spent"]')).toBeNull();
    });

    it('adds a suggested dinner on a chosen day, after the existing steps, without sorting the day by time', async () => {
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
      const after = serverBudget({ estimatedSpent: 740, remaining: 2260 });
      // The server puts the new step last; no reorder request follows (checked by http.verify()), although 11:00 < 12:30.
      flush(add, trip([lunch, walk, { ...added, estimatedCost: 440, costCategory: 'FOOD', priceUnknown: false }], after));
      await stable();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('« Le Chalet » ajouté au programme.');
      expect(el().querySelector('[data-testid="budget-spent"]')?.textContent).toBe('740 MAD');
      expect(stepNames()).toEqual(['Dar Yacout', 'Balade à cheval', 'Le Chalet']);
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

    // --- P1.c.4.c.1 : étapes « À planifier » (visitDate null) et voyage sans dates ---------------------------------

    const kite = target('ACTIVITY', 60, { name: 'Kitesurf', city: 'Essaouira' });
    /** A step without date (« À planifier »), as the server sends it. */
    const toPlan = step(5, 2, { target: kite, durationMinutes: 90, costCategory: 'TRANSPORT_AND_VISITS', estimatedCost: null, priceUnknown: true });
    const undatedTrip = (items: ItineraryItem[] = []) => ({ ...trip(items, null), startDate: null, endDate: null });
    const dayNav = () => el().querySelector('nav[aria-label="Jours du séjour"]');
    const currentTab = () => dayNav()?.querySelector('[aria-current="true"]')?.textContent?.replace(/\s+/g, ' ').trim();
    const dayTitle = () => el().querySelector('#day-title')?.textContent?.replace(/\s+/g, ' ').trim();

    it('shows a trip without dates with an explicit message, no day tab nor "0 jour", and lets steps be added', async () => {
      await open(undatedTrip());
      expect(el().querySelector('[data-testid="trip-length"]')?.textContent?.trim()).toBe('Dates à définir');
      expect(text()).not.toMatch(/\b0 jour/);
      expect(dayNav()).toBeNull();
      expect(el().querySelector('[data-testid="undated-notice"]')?.textContent?.replace(/\s+/g, ' ')).toContain(
        'Ce voyage n’a pas encore de dates : vous pouvez déjà ajouter des étapes, elles restent « À planifier ».',
      );
      expect(el().querySelector('[data-testid="undated-notice"] a')?.getAttribute('href')).toBe('/planner/12/edit');
      expect(dayTitle()).toBe('Étapes à planifier');
      expect(text()).toContain('Aucune étape pour le moment');
      expect(text()).not.toContain('Journée libre');
      expect(button('Ajouter une étape')).toBeTruthy();
      expect(button('+ Ajouter').disabled).toBe(false);
      expect(button('+ Dîner').disabled).toBe(false);
    });

    it('adds a step to a trip without dates with visitDate null, « À planifier » being the only choice', async () => {
      await open(undatedTrip());
      button('+ Ajouter').click();
      await stable();
      expect(optionTexts('#step-day')).toEqual(['À planifier']);
      expect(selected('#step-day')).toBe('À planifier');
      expect(el().querySelector('#step-day-hint')?.textContent).toContain('« À planifier » : étape sans date');
      button('Ajouter au programme').click();
      const add = one(`${API}/itineraries/12/items`);
      expect(add.request.body).toEqual({ destinationId: null, listingId: 60, visitDate: null, startTime: '09:30', durationMinutes: null, mealType: null, notes: null });
      flush(add, undatedTrip([{ ...toPlan, position: 0, startTime: '09:30:00', durationMinutes: null }]));
      await stable();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('« Kitesurf » ajouté au programme.');
      expect(dayNav()).toBeNull();
      expect(dayTitle()).toBe('Étapes à planifier');
      expect(el().querySelector('ol[aria-labelledby="day-title"]')?.textContent).toContain('Kitesurf');
      expect(el().querySelector('#planner-editor-title')).toBeNull();
    });

    it('edits a step of a trip without dates, keeping visitDate null (no date made up)', async () => {
      await open(undatedTrip([toPlan]));
      button('Modifier « Kitesurf »').click();
      await stable();
      expect(optionTexts('#step-day')).toEqual(['À planifier']);
      type('#step-notes', 'Avec moniteur');
      button('Enregistrer').click();
      const update = one(`${API}/itineraries/12/items/5`);
      expect(update.request.body).toEqual({ destinationId: null, listingId: 60, visitDate: null, startTime: null, durationMinutes: 90, mealType: null, notes: 'Avec moniteur' });
      flush(update, undatedTrip([{ ...toPlan, notes: 'Avec moniteur' }]));
      await stable();
      expect(text()).toContain('Avec moniteur');
    });

    it('offers « À planifier » after the days of a dated trip, the shown day staying the default, and adds a step without date', async () => {
      await open();
      button('+ Dîner').click();
      await stable();
      const options = optionTexts('#step-day');
      expect(options).toHaveLength(3);
      expect(options[0]).toMatch(/^Jour 1 · /);
      expect(options[1]).toMatch(/^Jour 2 · /);
      expect(options[2]).toBe('À planifier');
      expect(selected('#step-day')).toMatch(/^Jour 1 · /);
      type('#step-day', '');
      button('Ajouter au programme').click();
      const add = one(`${API}/itineraries/12/items`);
      expect(add.request.body).toEqual({ destinationId: null, listingId: 50, visitDate: null, startTime: '20:00', durationMinutes: null, mealType: 'DINNER', notes: null });
      const added = step(3, 2, { target: target('RESTAURANT', 50, { name: 'Le Chalet', city: 'Essaouira' }), startTime: '20:00:00', mealType: 'DINNER' });
      // Already last (steps without date come after the dated ones): no reorder request.
      flush(add, trip([lunch, walk, added]));
      await stable();
      expect(currentTab()).toMatch(/^À planifier/);
      expect(dayTitle()).toBe('Étapes à planifier');
      expect(el().querySelector('ol[aria-labelledby="day-title"]')?.textContent).toContain('Le Chalet');
    });

    it('edits a step to plan: pre-filled with « À planifier », kept null when saved, then placed on a day', async () => {
      await open(trip([lunch, walk, toPlan]));
      button('À planifier').click();
      await stable();
      button('Modifier « Kitesurf »').click();
      await stable();
      expect(selected('#step-day')).toBe('À planifier');
      button('Enregistrer').click();
      const keep = one(`${API}/itineraries/12/items/5`);
      expect(keep.request.body).toEqual({ destinationId: null, listingId: 60, visitDate: null, startTime: null, durationMinutes: 90, mealType: null, notes: null });
      flush(keep, trip([lunch, walk, toPlan]));
      await stable();
      expect(currentTab()).toMatch(/^À planifier/);

      button('Modifier « Kitesurf »').click();
      await stable();
      type('#step-day', '2027-04-04');
      button('Enregistrer').click();
      const placed = one(`${API}/itineraries/12/items/5`);
      expect(placed.request.body.visitDate).toBe('2027-04-04');
      flush(placed, trip([lunch, walk, { ...toPlan, visitDate: '2027-04-04' }]));
      await stable();
      expect(currentTab()).toMatch(/^Jour 2/);
      expect(dayTitle()).toMatch(/^Jour 2 · /);
      expect(button('À planifier')).toBeUndefined();
    });

    it('selects the first day again when the last step to plan is removed, without an empty tab', async () => {
      await open(trip([lunch, walk, toPlan]));
      button('À planifier').click();
      await stable();
      button('Retirer « Kitesurf »').click();
      flush(one(`${API}/itineraries/12/items/5`), trip([lunch, walk]));
      await stable();
      expect(button('À planifier')).toBeUndefined();
      expect(currentTab()).toMatch(/^Jour 1/);
      expect(dayTitle()).toMatch(/^Jour 1 · /);
    });

    it('keeps the saved date of a step of a trip with a start date only, without erasing it', async () => {
      await open({ ...trip([{ ...toPlan, visitDate: '2027-04-05' }], null), endDate: null });
      expect(dayNav()).toBeNull();
      button('Modifier « Kitesurf »').click();
      await stable();
      expect(selected('#step-day')).toMatch(/\(date enregistrée\)$/);
      expect(optionTexts('#step-day')).toHaveLength(2);
      button('Enregistrer').click();
      const update = one(`${API}/itineraries/12/items/5`);
      expect(update.request.body.visitDate).toBe('2027-04-05');
      flush(update, { ...trip([{ ...toPlan, visitDate: '2027-04-05' }], null), endDate: null });
      await stable();
    });

    it('shows a validation error instead of ignoring an invalid step, then saves it once corrected', async () => {
      await open();
      button('+ Dîner').click();
      await stable();
      type('#step-duration', '0');
      button('Ajouter au programme').click();
      await stable();
      // No request (checked by http.verify()), an explicit message and the field marked.
      expect(el().querySelector('[data-testid="step-error"]')?.textContent).toContain('Corrigez les champs signalés avant d’enregistrer l’étape.');
      expect(el().querySelector('[data-testid="step-error"]')?.getAttribute('role')).toBe('alert');
      expect(el().querySelector('#step-duration')?.getAttribute('aria-invalid')).toBe('true');
      type('#step-duration', '60');
      button('Ajouter au programme').click();
      const add = one(`${API}/itineraries/12/items`);
      expect(add.request.body.durationMinutes).toBe(60);
      expect(add.request.body.visitDate).toBe('2027-04-03');
      const added = step(3, 2, { visitDate: '2027-04-03', target: target('RESTAURANT', 50, { name: 'Le Chalet' }), startTime: '20:00:00', mealType: 'DINNER', durationMinutes: 60 });
      flush(add, trip([lunch, walk, added]));
      await stable();
      expect(el().querySelector('[data-testid="step-error"]')).toBeNull();
    });

    it('moves a step being added to the newly shown day, and closes a step being edited when the day changes', async () => {
      await open();
      button('+ Dîner').click();
      await stable();
      expect(selected('#step-day')).toMatch(/^Jour 1 · /);
      button('Jour 2').click();
      await stable();
      expect(selected('#step-day')).toMatch(/^Jour 2 · /);
      button('Annuler').click();
      await stable();
      button('Jour 1').click();
      await stable();
      button('Modifier « Dar Yacout »').click();
      await stable();
      expect(el().querySelector('#planner-editor-title')).not.toBeNull();
      button('Jour 2').click();
      await stable();
      expect(el().querySelector('#planner-editor-title')).toBeNull();
      expect(dayTitle()).toMatch(/^Jour 2 · /);
    });

    // --- P1.c.4.c.2 : ordre manuel prioritaire, récupération après un échec -----------------------------------------

    /** A morning step placed by the user AFTER the 12:30 lunch. */
    const morning = step(2, 1, {
      visitDate: '2027-04-03',
      startTime: '09:00:00',
      target: target('ACTIVITY', 40, { name: 'Balade à cheval', city: 'Essaouira' }),
      costCategory: 'TRANSPORT_AND_VISITS',
      estimatedCost: 0,
      priceUnknown: false,
    });
    const dinnerOnDay1 = step(3, 2, { visitDate: '2027-04-03', startTime: '20:00:00', mealType: 'DINNER', target: target('RESTAURANT', 50, { name: 'Le Chalet', city: 'Essaouira' }) });
    const alert = () => el().querySelector('[role="alert"]')?.textContent?.replace(/\s+/g, ' ').trim();
    const failure = (req: TestRequest, status: number, message: string) => req.flush({ status, message }, { status, statusText: 'Error' });

    it('keeps a 12:30 step before a 09:00 step as saved, on loading the trip (reload), without any request', async () => {
      await open(trip([lunch, morning]));
      expect(stepNames()).toEqual(['Dar Yacout', 'Balade à cheval']);
      const times = [...el().querySelectorAll('ol[aria-labelledby="day-title"] > li:not([aria-hidden]) span.font-semibold.text-terracotta-700')].map((t) => t.textContent!.trim());
      expect(times).toEqual(['12:30', '09:00']);
    });

    it('keeps the place of a step whose time changes (one request, no reorder)', async () => {
      await open(trip([lunch, morning]));
      button('Modifier « Balade à cheval »').click();
      await stable();
      type('#step-time', '07:00');
      button('Enregistrer').click();
      const update = one(`${API}/itineraries/12/items/2`);
      expect(update.request.body.startTime).toBe('07:00');
      flush(update, trip([lunch, { ...morning, startTime: '07:00:00' }]));
      await stable();
      expect(stepNames()).toEqual(['Dar Yacout', 'Balade à cheval']);
      expect(el().querySelector('[role="status"]')?.textContent).toContain('« Balade à cheval » modifié.');
    });

    it('keeps the relative place of a step moved to another day by its date (no reorder)', async () => {
      const early = step(3, 2, { visitDate: '2027-04-04', startTime: '08:00:00', target: target('RESTAURANT', 50, { name: 'Le Chalet', city: 'Essaouira' }) });
      await open(trip([lunch, morning, early]));
      button('Modifier « Dar Yacout »').click();
      await stable();
      type('#step-day', '2027-04-04');
      button('Enregistrer').click();
      const update = one(`${API}/itineraries/12/items/1`);
      expect(update.request.body.visitDate).toBe('2027-04-04');
      flush(update, trip([{ ...lunch, visitDate: '2027-04-04' }, morning, early]));
      await stable();
      expect(dayTitle()).toMatch(/^Jour 2 · /);
      expect(stepNames()).toEqual(['Dar Yacout', 'Le Chalet']);
    });

    it('changes the order with the move buttons only, and shows the order saved by the server', async () => {
      await open(trip([lunch, morning]));
      el().querySelector<HTMLButtonElement>('button[aria-label="Monter « Balade à cheval »"]')!.click();
      const order = one(`${API}/itineraries/12/items/order`);
      expect(order.request.body).toEqual({ itemIds: [2, 1] });
      flush(order, trip([{ ...morning, position: 0 }, { ...lunch, position: 1 }]));
      await stable();
      expect(stepNames()).toEqual(['Balade à cheval', 'Dar Yacout']);
      expect(el().querySelector('[role="status"]')?.textContent).toContain('« Balade à cheval » déplacé.');
    });

    it('reloads the trip after a failed move, says the move was not saved, and lets the user try again', async () => {
      await open(trip([lunch, morning]));
      el().querySelector<HTMLButtonElement>('button[aria-label="Descendre « Dar Yacout »"]')!.click();
      failure(one(`${API}/itineraries/12/items/order`), 500, 'Erreur interne.');
      flush(one(`${API}/itineraries/12`), trip([lunch, morning]));
      await stable();
      expect(alert()).toContain('Le déplacement de « Dar Yacout » n’a pas été enregistré');
      expect(alert()).toContain('L’ordre affiché est celui enregistré ; vous pouvez réessayer.');
      expect(stepNames()).toEqual(['Dar Yacout', 'Balade à cheval']);

      el().querySelector<HTMLButtonElement>('button[aria-label="Descendre « Dar Yacout »"]')!.click();
      const retry = one(`${API}/itineraries/12/items/order`);
      expect(retry.request.body).toEqual({ itemIds: [2, 1] });
      flush(retry, trip([{ ...morning, position: 0 }, { ...lunch, position: 1 }]));
      await stable();
      expect(alert()).toBeUndefined();
      expect(stepNames()).toEqual(['Balade à cheval', 'Dar Yacout']);
    });

    it('after an add whose answer failed but which was saved: reloads, shows it as added and closes the editor (no duplicate)', async () => {
      await open(trip([lunch, morning]));
      button('+ Dîner').click();
      await stable();
      button('Ajouter au programme').click();
      one(`${API}/itineraries/12/items`).error(new ProgressEvent('error'));
      flush(one(`${API}/itineraries/12`), trip([lunch, morning, dinnerOnDay1]));
      await stable();
      expect(el().querySelector('[role="status"]')?.textContent).toContain('« Le Chalet » a bien été ajouté au programme, bien que la réponse du serveur ne soit pas arrivée.');
      expect(alert()).toBeUndefined();
      expect(el().querySelector('#planner-editor-title')).toBeNull();
      expect(button('Ajouter au programme')).toBeUndefined();
      expect(stepNames()).toEqual(['Dar Yacout', 'Balade à cheval', 'Le Chalet']);
    });

    it('after a refused add: reloads, keeps the editor open with the error, and a retry adds the step once', async () => {
      await open(trip([lunch, morning]));
      button('+ Dîner').click();
      await stable();
      button('Ajouter au programme').click();
      failure(one(`${API}/itineraries/12/items`), 422, 'Un itinéraire ne peut pas contenir plus de 100 étapes.');
      flush(one(`${API}/itineraries/12`), trip([lunch, morning]));
      await stable();
      expect(alert()).toContain('Un itinéraire ne peut pas contenir plus de 100 étapes.');
      expect(el().querySelector('#planner-editor-title')).not.toBeNull();
      expect(stepNames()).toEqual(['Dar Yacout', 'Balade à cheval']);

      button('Ajouter au programme').click();
      flush(one(`${API}/itineraries/12/items`), trip([lunch, morning, dinnerOnDay1]));
      await stable();
      expect(stepNames()).toEqual(['Dar Yacout', 'Balade à cheval', 'Le Chalet']);
      expect(el().querySelector('#planner-editor-title')).toBeNull();
    });

    it('after a failed change of a step: reloads, keeps the editor open, and a retry updates the same step', async () => {
      await open(trip([lunch, morning]));
      button('Modifier « Balade à cheval »').click();
      await stable();
      type('#step-time', '07:00');
      button('Enregistrer').click();
      failure(one(`${API}/itineraries/12/items/2`), 503, 'Service indisponible.');
      flush(one(`${API}/itineraries/12`), trip([lunch, morning]));
      await stable();
      expect(alert()).toContain('Service indisponible.');
      expect(el().querySelector('#planner-editor-title')?.textContent).toContain('Modifier « Balade à cheval »');
      expect(el().querySelector<HTMLInputElement>('#step-time')?.value).toBe('07:00');

      button('Enregistrer').click();
      const retry = one(`${API}/itineraries/12/items/2`);
      expect(retry.request.method).toBe('PUT');
      flush(retry, trip([lunch, { ...morning, startTime: '07:00:00' }]));
      await stable();
      expect(stepNames()).toEqual(['Dar Yacout', 'Balade à cheval']);
      expect(el().querySelector('#planner-editor-title')).toBeNull();
    });

    it('keeps the manual order of the steps to plan (visitDate null): an add goes after them, the buttons swap them', async () => {
      await open(undatedTrip([toPlan]));
      button('+ Dîner').click();
      await stable();
      expect(selected('#step-day')).toBe('À planifier');
      button('Ajouter au programme').click();
      const add = one(`${API}/itineraries/12/items`);
      expect(add.request.body.visitDate).toBeNull();
      const dinner = { ...dinnerOnDay1, visitDate: null };
      flush(add, undatedTrip([toPlan, dinner]));
      await stable();
      expect(stepNames()).toEqual(['Kitesurf', 'Le Chalet']);

      el().querySelector<HTMLButtonElement>('button[aria-label="Monter « Le Chalet »"]')!.click();
      const order = one(`${API}/itineraries/12/items/order`);
      expect(order.request.body).toEqual({ itemIds: [3, 5] });
      flush(order, undatedTrip([{ ...dinner, position: 0 }, { ...toPlan, position: 1 }]));
      await stable();
      expect(stepNames()).toEqual(['Le Chalet', 'Kitesurf']);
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
