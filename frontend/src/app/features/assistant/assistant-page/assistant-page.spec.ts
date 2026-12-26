import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../environments/environment';
import { AssistantPlan } from '../../../core/api/assistant';
import { BudgetBreakdown } from '../../../core/api/itinerary';
import AssistantPage from './assistant-page';
import { STANDING_LABELS, THEME_LABELS } from '../../planner/planner-meta';
// Server source of the advisory labels, read as text at build time (labels must stay identical on both sides).
// @ts-expect-error -- a Java file has no type declaration; the text loader returns its content as a string.
import advisoriesSource from '../../../../../../backend/morocco-travel-api/src/main/java/ma/moroccotravel/api/service/AssistantAdvisories.java' with { loader: 'text' };

const API = environment.apiBaseUrl;
const destination = { id: 4, name: 'Essaouira', description: '', city: 'Essaouira', region: 'Marrakech-Safi', category: 'BEACH', imageUrl: null, latitude: null, longitude: null, createdAt: '', updatedAt: '' };

@Component({ template: '' })
class Blank {}

function breakdown(estimatedSpent: number, overBudget: boolean): BudgetBreakdown {
  return {
    currency: 'MAD', budget: 1000, estimatedSpent, remaining: 1000 - estimatedSpent, overBudget, complete: true,
    unknownPriceCount: 0, travelers: 2, dayCount: 2, nightCount: 1, dailyAverage: 500,
    envelopes: [
      { category: 'ACCOMMODATION', sharePercent: 40, planned: 400, estimated: 500, remaining: -100, over: true, includesTransportProvision: false },
      { category: 'FOOD', sharePercent: 30, planned: 300, estimated: 300, remaining: 0, over: false, includesTransportProvision: false },
      { category: 'TRANSPORT_AND_VISITS', sharePercent: 30, planned: 300, estimated: 300, remaining: 0, over: false, includesTransportProvision: true },
    ],
    daily: [], unscheduled: null, warnings: ['Avertissement du budget.'],
  };
}

/** Parameters the plan was generated with: deliberately different from the form's values. */
const USED = { destinationId: 4, startDate: '2099-01-10', days: 2, travelerProfile: 'FAMILY' as const, travelerCount: 4, budget: 1000, preferences: ['NATURE' as const], message: null };

function plan(overrides: Partial<AssistantPlan> = {}): AssistantPlan {
  return {
    status: 'PLAN', questions: [], summary: 'Deux jours au bord de l’océan.', rationale: 'Rythme calme.',
    destination: { id: 4, name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi' },
    startDate: '2099-01-10', endDate: '2099-01-11', travelerCount: 2, budget: 1000,
    estimatedTotal: 1100, costComplete: true, withinBudget: false,
    days: [
      {
        dayNumber: 1, date: '2099-01-10', title: 'Arrivée', estimatedCost: 800, steps: [
          { listingId: 10, type: 'ACCOMMODATION', name: 'Riad Mogador', imageUrl: null, startTime: '15:00:00', durationMinutes: 60, mealType: null, note: 'Installation', unitPrice: 500, priceUnit: 'PER_NIGHT', estimatedCost: 500, nightsCounted: 1 },
          { listingId: 11, type: 'RESTAURANT', name: 'Chez Sam', imageUrl: null, startTime: '20:00', durationMinutes: 90, mealType: 'DINNER', note: null, unitPrice: 150, priceUnit: 'AVERAGE_PER_PERSON', estimatedCost: 300, nightsCounted: null },
        ],
      },
      {
        dayNumber: 2, date: '2099-01-11', title: 'Plage', estimatedCost: 300, steps: [
          { listingId: 12, type: 'ACTIVITY', name: 'Surf', imageUrl: null, startTime: '10:00', durationMinutes: 120, mealType: null, note: null, unitPrice: 150, priceUnit: 'PER_PERSON', estimatedCost: 300, nightsCounted: null },
        ],
      },
    ],
    warnings: ['Estimation indicative.'], provider: 'Anthropic Claude', model: 'claude-opus-5-5',
    parameters: USED, budgetBreakdown: breakdown(1100, true), complete: true, issues: [],
    currency: 'MAD', exchangeRate: null, exchangeRateDate: null, exchangeRateSource: null,
    ...overrides,
  };
}

describe('AssistantPage', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const el = () => harness.routeNativeElement!;
  const text = () => el().textContent!.replace(/\s+/g, ' ');
  const stable = async () => { harness.fixture.detectChanges(); await harness.fixture.whenStable(); };
  const button = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim().startsWith(label))!;
  const set = (selector: string, value: string) => {
    const input = el().querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
  };
  const flush = (req: TestRequest, body: unknown) => req.flush(body as Parameters<TestRequest['flush']>[0]);

  async function open(available: boolean): Promise<void> {
    harness = await RouterTestingHarness.create('/assistant');
    flush(http.expectOne(`${API}/assistant/status`), { available, provider: 'Anthropic Claude', model: 'claude-opus-5-5', message: available ? 'ok' : 'L’assistant IA n’est pas configuré sur le serveur (ANTHROPIC_API_KEY).' });
    flush(http.expectOne((r) => r.url === `${API}/destinations`), { content: [destination], page: 0, size: 100, totalElements: 1, totalPages: 1, first: true, last: true });
    await stable();
  }

  async function fillAndGenerate(): Promise<TestRequest> {
    const select = el().querySelector<HTMLSelectElement>('#assistant-destination')!;
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    set('#assistant-start', '2099-01-10');
    set('#assistant-days', '2');
    set('#assistant-budget', '1000');
    await stable();
    button('Générer').click();
    await stable();
    return http.expectOne(`${API}/assistant/plan`);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'assistant', component: AssistantPage },
          { path: 'planner/:id', component: Blank },
          { path: 'planner/new', component: Blank },
          { path: 'catalog/:type/:id', component: Blank },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('explains when the AI is not configured and disables generation', async () => {
    await open(false);

    expect(text()).toContain('Assistant IA indisponible');
    expect(text()).toContain('ANTHROPIC_API_KEY');
    expect(button('Générer').disabled).toBe(true);
  });

  it('does not call the AI when the form is invalid', async () => {
    await open(true);

    button('Générer').click();
    await stable();

    expect(text()).toContain('Choisissez une destination.');
    http.expectNone(`${API}/assistant/plan`);
  });

  it('shows the server error message instead of a fake plan', async () => {
    await open(true);
    const req = await fillAndGenerate();

    req.flush({ status: 503, message: 'L’assistant IA est injoignable pour le moment.' }, { status: 503, statusText: 'Service Unavailable' });
    await stable();

    expect(text()).toContain('L’assistant IA est injoignable pour le moment.');
    expect(text()).not.toContain('Programme proposé');
  });

  it('displays the server amounts, re-checks edits on the server without computing locally, and saves the parameters used', async () => {
    await open(true);
    const req = await fillAndGenerate();
    expect(req.request.body).toEqual(expect.objectContaining({ destinationId: 4, startDate: '2099-01-10', days: 2, budget: 1000, travelerProfile: 'COUPLE', travelerCount: 2 }));
    flush(req, plan());
    await stable();

    expect(text()).toContain('Programme proposé');
    expect(text()).toContain('Riad Mogador');
    expect(text()).toContain('1 nuit');
    expect(el().querySelector('[data-testid="assistant-total"]')!.textContent!.replace(/\s+/g, ' ')).toContain('1 100 MAD');
    expect(text()).toContain('Dépassement du budget');
    expect(el().querySelector('[data-testid="assistant-envelopes"]')!.textContent!.replace(/\s+/g, ' ')).toContain('Hébergement · 40 %');
    expect(text()).toContain('Avertissement du budget.');

    button('Retirer').click(); // removes the riad: the browser does not recompute anything
    await stable();
    expect(text()).not.toContain('Riad Mogador');
    expect(el().querySelector('[data-testid="assistant-total"]')!.textContent!.replace(/\s+/g, ' ')).toContain('1 100 MAD');
    expect(text()).toContain('Mise à jour des montants…');
    const estimate = http.expectOne(`${API}/assistant/estimate`);
    expect(estimate.request.body).toEqual({
      parameters: USED, summary: 'Deux jours au bord de l’océan.', rationale: 'Rythme calme.',
      days: [
        { dayNumber: 1, title: 'Arrivée', steps: [{ listingId: 11, startTime: '20:00', durationMinutes: 90, mealType: 'DINNER', note: null }] },
        { dayNumber: 2, title: 'Plage', steps: [{ listingId: 12, startTime: '10:00', durationMinutes: 120, mealType: null, note: null }] },
      ],
    });
    const rechecked = plan();
    const edited: AssistantPlan = {
      ...rechecked, estimatedTotal: 640, withinBudget: true, budgetBreakdown: breakdown(640, false),
      days: [{ ...rechecked.days[0], estimatedCost: 300, steps: [rechecked.days[0].steps[1]] }, { ...rechecked.days[1], estimatedCost: 340 }],
    };
    flush(estimate, edited);
    await stable();
    expect(el().querySelector('[data-testid="assistant-total"]')!.textContent!.replace(/\s+/g, ' ')).toContain('640 MAD');
    expect(text()).toContain('Dans le budget');
    expect(text()).toContain('340 MAD');
    expect(text()).not.toContain('Mise à jour des montants…');

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    // Re-checked at the current rate first; same amounts: saved without asking anything.
    const check = http.expectOne(`${API}/assistant/estimate`);
    http.expectNone(`${API}/assistant/itineraries`);
    flush(check, structuredClone(edited));
    await stable();
    expect(el().querySelector('[data-testid="assistant-rate-change"]')).toBeNull();
    const save = http.expectOne(`${API}/assistant/itineraries`);
    expect(save.request.body.itinerary).toEqual(expect.objectContaining({ title: 'Séjour à Essaouira', startDate: '2099-01-10', endDate: '2099-01-11', mainDestinationId: 4, travelerProfile: 'FAMILY', travelerCount: 4, budget: 1000, currency: 'MAD', preferences: ['NATURE'] }));
    expect(save.request.body.items).toEqual([
      { destinationId: null, listingId: 11, visitDate: '2099-01-10', startTime: '20:00', durationMinutes: 90, mealType: 'DINNER', notes: null },
      { destinationId: null, listingId: 12, visitDate: '2099-01-11', startTime: '10:00', durationMinutes: 120, mealType: null, notes: null },
    ]);
    flush(save, { id: 40 });
    await stable();
    expect(TestBed.inject(Router).url).toBe('/planner/40');
  });

  it('keeps only the answer for the latest edit and reports a failed re-check', async () => {
    await open(true);
    flush(await fillAndGenerate(), plan());
    await stable();

    button('Retirer').click();
    await stable();
    const first = http.expectOne(`${API}/assistant/estimate`);
    button('Retirer').click();
    await stable();
    expect(first.cancelled).toBe(true);
    http.expectOne(`${API}/assistant/estimate`).flush({ status: 503, message: 'Taux indisponible.' }, { status: 503, statusText: 'Service Unavailable' });
    await stable();

    expect(text()).toContain('Les montants n’ont pas pu être recalculés : Taux indisponible.');
    expect(text()).not.toContain('Mise à jour des montants…');
  });

  it('flags an incomplete programme with the server issues', async () => {
    await open(true);
    flush(await fillAndGenerate(), plan({
      complete: false,
      issues: [
        { code: 'MISSING_DAY', dayNumber: 2, message: 'Jour 2 : l’assistant n’a proposé aucun programme pour cette journée.' },
        { code: 'DUPLICATE_ACTIVITY', dayNumber: null, message: '« Surf » est prévu 2 fois (jours 1, 2).' },
      ],
    }));
    await stable();

    const issues = el().querySelector('[data-testid="assistant-issues"]')!.textContent!.replace(/\s+/g, ' ');
    expect(issues).toContain('Programme incomplet');
    expect(issues).toContain('Jour 2 : l’assistant n’a proposé aucun programme pour cette journée.');
    expect(issues).toContain('« Surf » est prévu 2 fois (jours 1, 2).');
  });

  it('does not flag a complete programme and states that the budget includes transport', async () => {
    await open(true);
    expect(text()).toContain('Pour tout le groupe, transport compris.');
    expect(text()).not.toContain('hors transport');
    flush(await fillAndGenerate(), plan());
    await stable();

    expect(el().querySelector('[data-testid="assistant-issues"]')).toBeNull();
  });

  it('accepts up to 14 days and refuses 15 without calling the AI', async () => {
    await open(true);
    expect(el().querySelector<HTMLInputElement>('#assistant-days')!.max).toBe('14');
    const select = el().querySelector<HTMLSelectElement>('#assistant-destination')!;
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    set('#assistant-start', '2099-01-10');
    set('#assistant-days', '15');
    await stable();
    button('Générer').click();
    await stable();

    expect(text()).toContain('La durée doit être comprise entre 1 et 14 jours.');
    http.expectNone(`${API}/assistant/plan`);

    set('#assistant-days', '14');
    await stable();
    expect(text()).not.toContain('La durée doit être comprise entre 1 et 14 jours.');
    button('Générer').click();
    await stable();
    const req = http.expectOne(`${API}/assistant/plan`);
    expect(req.request.body).toEqual(expect.objectContaining({ days: 14, startDate: '2099-01-10' }));
    flush(req, plan());
    await stable();
  });

  it('shows the assistant questions when information is missing', async () => {
    await open(true);
    const req = await fillAndGenerate();
    flush(req, plan({ status: 'NEEDS_INFO', questions: ['Voyagez-vous avec des enfants ?'], days: [] }));
    await stable();

    expect(text()).toContain('L’assistant a besoin de précisions');
    expect(text()).toContain('Voyagez-vous avec des enfants ?');
    button('Compléter ma demande').click();
    await stable();
    expect(el().querySelector('#assistant-message')).not.toBeNull();
  });

  // --- P1.b : devises ------------------------------------------------------------------------------------

  /** Same plan as the server would answer in euros (1 MAD = 0,090582 EUR). */
  function euroPlan(overrides: Partial<AssistantPlan> = {}): AssistantPlan {
    const base = plan();
    return plan({
      currency: 'EUR', exchangeRate: 0.090582, exchangeRateDate: '2026-12-20', exchangeRateSource: 'ExchangeRate-API (open.er-api.com)',
      parameters: { ...USED, budget: 1000, currency: 'EUR' }, budget: 1000, estimatedTotal: 99.64,
      budgetBreakdown: { ...breakdown(99.64, false), currency: 'EUR', envelopes: breakdown(0, false).envelopes.map((e) => ({ ...e, estimated: e.category === 'ACCOMMODATION' ? 45.29 : 27.18 })) },
      days: [
        { ...base.days[0], estimatedCost: 72.47, steps: [{ ...base.days[0].steps[0], unitPrice: 45.29, estimatedCost: 45.29 }, { ...base.days[0].steps[1], unitPrice: 13.59, estimatedCost: 27.18 }] },
        { ...base.days[1], estimatedCost: 27.17, steps: [{ ...base.days[1].steps[0], unitPrice: 13.59, estimatedCost: 27.17 }] },
      ],
      ...overrides,
    });
  }

  async function generateIn(currency: string, body: AssistantPlan): Promise<TestRequest> {
    await open(true);
    set('#assistant-currency', currency);
    const req = await fillAndGenerate();
    flush(req, body);
    await stable();
    return req;
  }

  it('offers the six currencies, MAD by default, and sends the chosen one with the typed budget', async () => {
    await open(true);
    const select = el().querySelector<HTMLSelectElement>('#assistant-currency')!;
    expect([...select.options].map((o) => o.value)).toEqual(['MAD', 'EUR', 'USD', 'GBP', 'SAR', 'AED']);
    expect(select.value).toBe('MAD');
    expect(text()).toContain('Budget total (MAD)');
    expect(el().querySelector('[data-testid="assistant-currency-hint"]')).toBeNull();

    set('#assistant-currency', 'GBP');
    await stable();
    expect(text()).toContain('Budget total (GBP)');
    const hint = el().querySelector('[data-testid="assistant-currency-hint"]')!;
    expect(hint.textContent).toContain('Montants indicatifs');
    expect(hint.querySelector('a')!.getAttribute('href')).toBe('https://www.exchangerate-api.com');

    const req = await fillAndGenerate();
    expect(req.request.body).toEqual(expect.objectContaining({ budget: 1000, currency: 'GBP' }));
    expect(req.request.body).not.toHaveProperty('exchangeRate');
    flush(req, plan());
    await stable();
  });

  it('refuses a budget above the planner limit in the chosen currency, without calling the AI', async () => {
    await open(true);
    set('#assistant-currency', 'EUR');
    const select = el().querySelector<HTMLSelectElement>('#assistant-destination')!;
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change'));
    set('#assistant-start', '2099-01-10');
    set('#assistant-budget', '10000001');
    await stable();
    button('Générer').click();
    await stable();

    expect(text()).toContain('Indiquez un montant entre 0 et 10 000 000 EUR.');
    http.expectNone(`${API}/assistant/plan`);
  });

  it('shows every amount in the plan currency, with the rate, its date, its source and the attribution', async () => {
    await generateIn('EUR', euroPlan());

    expect(el().querySelector('[data-testid="assistant-total"]')!.textContent!.replace(/\s+/g, ' ')).toContain('99,64 EUR');
    expect(text()).toContain('1 000 EUR'); // budget
    const envelopes = el().querySelector('[data-testid="assistant-envelopes"]')!.textContent!.replace(/\s+/g, ' ');
    expect(envelopes).toContain('45,29 EUR / 400 EUR');
    expect(envelopes).toContain('27,18 EUR / 300 EUR');
    expect(text()).toContain('72,47 EUR'); // day 1
    expect(text()).toContain('45,29 EUR'); // step
    expect(text()).not.toContain(' MAD /');
    const exchange = el().querySelector('[data-testid="assistant-exchange"]')!;
    expect(exchange.textContent!.replace(/\s+/g, ' ')).toContain('1 MAD = 0,090582 EUR');
    expect(exchange.textContent).toContain('ExchangeRate-API (open.er-api.com)');
    expect(exchange.textContent).toContain('indicatif');
    expect(exchange.querySelector('a')!.textContent).toContain('Rates By Exchange Rate API');
  });

  it('shows no rate for a plan in dirhams', async () => {
    await generateIn('MAD', plan());
    expect(el().querySelector('[data-testid="assistant-exchange"]')).toBeNull();
  });

  it('shows the 503 of the rate provider when generating', async () => {
    await open(true);
    set('#assistant-currency', 'AED');
    const req = await fillAndGenerate();
    req.flush({ status: 503, message: 'Taux de change indisponible pour le moment : réessayez plus tard ou choisissez le dirham (MAD)' }, { status: 503, statusText: 'Service Unavailable' });
    await stable();

    expect(text()).toContain('Taux de change indisponible pour le moment');
    expect(text()).not.toContain('Programme proposé');
  });

  it('saves with the currency and the typed budget when the amounts are unchanged, only once despite a double click', async () => {
    await generateIn('EUR', euroPlan());

    button('Enregistrer dans mes itinéraires').click();
    button('Enregistrer dans mes itinéraires').click();
    await stable();
    const check = http.expectOne(`${API}/assistant/estimate`); // a single re-check
    expect(check.request.body.parameters).toEqual({ ...USED, budget: 1000, currency: 'EUR' });
    expect(button('Enregistrement…').disabled).toBe(true);
    flush(check, euroPlan({ exchangeRateDate: '2026-12-21' })); // same rate and amounts, newer date: no question
    await stable();

    expect(el().querySelector('[data-testid="assistant-rate-change"]')).toBeNull();
    const save = http.expectOne(`${API}/assistant/itineraries`);
    expect(save.request.body.itinerary).toEqual(expect.objectContaining({ budget: 1000, currency: 'EUR' }));
    expect(save.request.body.itinerary).not.toHaveProperty('exchangeRate');
    flush(save, { id: 41 });
    await stable();
    expect(TestBed.inject(Router).url).toBe('/planner/41');
  });

  it('asks for confirmation when the rate changed, shows old and new amounts, and saves only once after it', async () => {
    await generateIn('EUR', euroPlan());

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    const newer = euroPlan({
      exchangeRate: 0.0912, exchangeRateDate: '2026-12-21', estimatedTotal: 100.32,
      budgetBreakdown: { ...euroPlan().budgetBreakdown!, estimatedSpent: 100.32, envelopes: euroPlan().budgetBreakdown!.envelopes.map((e) => ({ ...e, estimated: e.category === 'ACCOMMODATION' ? 45.6 : 27.36 })) },
    });
    flush(http.expectOne(`${API}/assistant/estimate`), newer);
    await stable();

    http.expectNone(`${API}/assistant/itineraries`); // never saved silently
    const rows = [...el().querySelectorAll('[data-testid="assistant-rate-change"] tbody tr')]
      .map((tr) => [...tr.children].map((cell) => cell.textContent!.replace(/\s+/g, ' ').trim()));
    expect(rows).toEqual([
      ['Taux de change', '1 MAD = 0,090582 EUR', '1 MAD = 0,0912 EUR'],
      ['Budget', '1 000 EUR', '1 000 EUR'],
      ['Coût estimé', '99,64 EUR', '100,32 EUR'],
      ['Hébergement', '45,29 EUR / 400 EUR', '45,60 EUR / 400 EUR'],
      ['Restauration', '27,18 EUR / 300 EUR', '27,36 EUR / 300 EUR'],
      ['Transport et visites', '27,18 EUR / 300 EUR', '27,36 EUR / 300 EUR'],
    ]);
    // The plan shown is untouched until the traveller confirms.
    expect(el().querySelector('[data-testid="assistant-total"]')!.textContent).toContain('99,64 EUR');
    expect(button('Enregistrer dans mes itinéraires').disabled).toBe(true);

    button('Enregistrer avec les nouveaux montants').click();
    button('Enregistrer avec les nouveaux montants')?.click();
    await stable();
    const save = http.expectOne(`${API}/assistant/itineraries`); // exactly one save
    expect(save.request.body.itinerary).toEqual(expect.objectContaining({ budget: 1000, currency: 'EUR' }));
    expect(el().querySelector('[data-testid="assistant-total"]')!.textContent).toContain('100,32 EUR');
    flush(save, { id: 42 });
    await stable();
    expect(TestBed.inject(Router).url).toBe('/planner/42');
  });

  it('cancels the confirmation without saving and keeps the plan, which can be saved later', async () => {
    await generateIn('EUR', euroPlan());

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    flush(http.expectOne(`${API}/assistant/estimate`), euroPlan({ exchangeRate: 0.0912, estimatedTotal: 100.32 }));
    await stable();
    button('Annuler').click();
    await stable();

    expect(el().querySelector('[data-testid="assistant-rate-change"]')).toBeNull();
    http.expectNone(`${API}/assistant/itineraries`);
    expect(el().querySelector('[data-testid="assistant-total"]')!.textContent).toContain('99,64 EUR');
    expect(text()).toContain('Riad Mogador');

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    flush(http.expectOne(`${API}/assistant/estimate`), euroPlan());
    await stable();
    flush(http.expectOne(`${API}/assistant/itineraries`), { id: 43 });
    await stable();
    expect(TestBed.inject(Router).url).toBe('/planner/43');
  });

  it('reports a 503 of the re-check or a failed save, keeps the plan and lets the traveller retry', async () => {
    await generateIn('EUR', euroPlan());

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    http.expectOne(`${API}/assistant/estimate`).flush({ status: 503, message: 'Taux de change indisponible pour le moment.' }, { status: 503, statusText: 'Service Unavailable' });
    await stable();
    expect(text()).toContain('Le programme n’a pas pu être vérifié avant l’enregistrement : Taux de change indisponible pour le moment.');
    http.expectNone(`${API}/assistant/itineraries`);
    expect(text()).toContain('Riad Mogador');
    expect(button('Enregistrer dans mes itinéraires').disabled).toBe(false);

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    flush(http.expectOne(`${API}/assistant/estimate`), euroPlan());
    await stable();
    http.expectOne(`${API}/assistant/itineraries`).flush({ status: 503, message: 'Taux de change indisponible pour le moment.' }, { status: 503, statusText: 'Service Unavailable' });
    await stable();
    expect(text()).toContain('Taux de change indisponible pour le moment.');
    expect(TestBed.inject(Router).url).toBe('/assistant');
    expect(text()).toContain('Riad Mogador');

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    flush(http.expectOne(`${API}/assistant/estimate`), euroPlan());
    await stable();
    flush(http.expectOne(`${API}/assistant/itineraries`), { id: 44 });
    await stable();
    expect(TestBed.inject(Router).url).toBe('/planner/44');
  });

  // --- P1.c.1 : thème et standing du plan transmis à l'enregistrement -----------------------------------

  it('saves the theme and the standing the plan was generated with, after the unchanged rate check', async () => {
    await generateIn('EUR', euroPlan({ parameters: { ...USED, budget: 1000, currency: 'EUR', theme: 'CULINARY_SAFARI', standing: 'LUXURY_RIAD' } }));

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    const check = http.expectOne(`${API}/assistant/estimate`);
    expect(check.request.body.parameters).toEqual(expect.objectContaining({ theme: 'CULINARY_SAFARI', standing: 'LUXURY_RIAD' }));
    flush(check, euroPlan({ parameters: { ...USED, budget: 1000, currency: 'EUR', theme: 'CULINARY_SAFARI', standing: 'LUXURY_RIAD' } }));
    await stable();

    expect(el().querySelector('[data-testid="assistant-rate-change"]')).toBeNull();
    const save = http.expectOne(`${API}/assistant/itineraries`);
    expect(save.request.body.itinerary).toEqual(expect.objectContaining({ theme: 'CULINARY_SAFARI', standing: 'LUXURY_RIAD', currency: 'EUR', budget: 1000 }));
    flush(save, { id: 45 });
    await stable();
    expect(TestBed.inject(Router).url).toBe('/planner/45');
  });

  it('sends a null theme and standing for a plan without them, and still asks before saving changed amounts', async () => {
    await generateIn('EUR', euroPlan());

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    flush(http.expectOne(`${API}/assistant/estimate`), euroPlan({ exchangeRate: 0.0912, estimatedTotal: 100.32 }));
    await stable();
    http.expectNone(`${API}/assistant/itineraries`);
    button('Enregistrer avec les nouveaux montants').click();
    await stable();

    const save = http.expectOne(`${API}/assistant/itineraries`);
    expect(save.request.body.itinerary.theme).toBeNull();
    expect(save.request.body.itinerary.standing).toBeNull();
    flush(save, { id: 46 });
    await stable();
  });

  // --- P1.c.3 : informations non bloquantes (advisories) -----------------------------------------------------

  const TRUNCATED = { code: 'CATALOG_TRUNCATED', message: 'L’assistant a sélectionné parmi 150 des 151 services disponibles pour votre séjour.' };
  const MUSEUM = { code: 'PREFERENCE_UNAVAILABLE', message: 'Aucune activité Musée n’est disponible pour votre séjour à cette destination.' };
  const advisoriesText = () => el().querySelector('[data-testid="assistant-advisories"]')?.textContent?.replace(/\s+/g, ' ') ?? null;

  it('shows the advisories in a separate, non-alarming "À savoir" block, apart from issues and warnings', async () => {
    await open(true);
    flush(await fillAndGenerate(), plan({
      advisories: [TRUNCATED, MUSEUM], complete: false,
      issues: [{ code: 'MISSING_DAY', dayNumber: 2, message: 'Jour 2 : rien de prévu.' }],
    }));
    await stable();

    const block = el().querySelector<HTMLElement>('[data-testid="assistant-advisories"]')!;
    expect(block.tagName).toBe('SECTION');
    expect(block.getAttribute('role')).toBeNull();
    expect(block.querySelector('[role="alert"]')).toBeNull();
    const heading = block.querySelector('h3')!;
    expect(heading.textContent).toContain('À savoir');
    expect(block.getAttribute('aria-labelledby')).toBe(heading.id);
    expect(heading.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect([...block.querySelectorAll('li')].map((li) => li.textContent!.trim())).toEqual([TRUNCATED.message, MUSEUM.message]);
    // Issues and warnings stay where they were, without the advisories.
    const issues = el().querySelector('[data-testid="assistant-issues"]')!.textContent!;
    expect(issues).toContain('Jour 2 : rien de prévu.');
    expect(issues).not.toContain(MUSEUM.message);
    expect(el().querySelector('[aria-label="Avertissements"]')!.textContent).not.toContain(TRUNCATED.message);
  });

  it('accepts an answer without the advisories field (older server) and shows no block', async () => {
    await open(true);
    const old = plan();
    delete old.advisories;
    flush(await fillAndGenerate(), old);
    await stable();

    expect(text()).toContain('Programme proposé');
    expect(el().querySelector('[data-testid="assistant-advisories"]')).toBeNull();
    button('Retirer').click();
    await stable();
    flush(http.expectOne(`${API}/assistant/estimate`), plan({ advisories: [] }));
    await stable();
    expect(el().querySelector('[data-testid="assistant-advisories"]')).toBeNull();
  });

  it('replaces the advisories with those of the re-check after an edit', async () => {
    await open(true);
    flush(await fillAndGenerate(), plan({ advisories: [TRUNCATED, MUSEUM] }));
    await stable();

    button('Retirer').click();
    await stable();
    expect(advisoriesText()).toContain(MUSEUM.message); // unchanged while the re-check runs
    flush(http.expectOne(`${API}/assistant/estimate`), plan({ advisories: [TRUNCATED] }));
    await stable();

    expect(advisoriesText()).toContain(TRUNCATED.message);
    expect(advisoriesText()).not.toContain(MUSEUM.message);
  });

  it('keeps the advisories of the plan shown during a rate confirmation, outside the comparison table', async () => {
    await generateIn('EUR', euroPlan({ advisories: [MUSEUM] }));

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    flush(http.expectOne(`${API}/assistant/estimate`), euroPlan({ exchangeRate: 0.0912, estimatedTotal: 100.32, advisories: [TRUNCATED] }));
    await stable();

    expect(el().querySelector('[data-testid="assistant-rate-change"]')).not.toBeNull();
    expect(advisoriesText()).toContain(MUSEUM.message);
    expect(advisoriesText()).not.toContain(TRUNCATED.message);
    const table = el().querySelector('[data-testid="assistant-rate-change"]')!.textContent!;
    expect(table).not.toContain(MUSEUM.message);
    expect(table).not.toContain(TRUNCATED.message);
    button('Annuler').click();
    await stable();
    expect(advisoriesText()).toContain(MUSEUM.message);
  });

  it('keeps the plan and its advisories after a failed save, and never sends them to be saved', async () => {
    await generateIn('EUR', euroPlan({ advisories: [MUSEUM] }));

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    flush(http.expectOne(`${API}/assistant/estimate`), euroPlan({ advisories: [MUSEUM] }));
    await stable();
    const save = http.expectOne(`${API}/assistant/itineraries`);
    expect(Object.keys(save.request.body).sort()).toEqual(['items', 'itinerary']);
    expect(JSON.stringify(save.request.body)).not.toContain('advisor');
    save.flush({ status: 500, message: 'Erreur serveur.' }, { status: 500, statusText: 'Server Error' });
    await stable();

    expect(TestBed.inject(Router).url).toBe('/assistant');
    expect(text()).toContain('Riad Mogador');
    expect(advisoriesText()).toContain(MUSEUM.message);
  });

  // --- P1.c.4.a : sélecteurs de thème et de standing -----------------------------------------------------------

  const THEMES = [
    ['COMPLETE_EXPERIENCE', 'Expérience complète'], ['HISTORY_HERITAGE', 'Histoire et patrimoine'],
    ['CULINARY_SAFARI', 'Safari culinaire'], ['CULTURE_CRAFT', 'Culture et artisanat'], ['NATURE_HIKING', 'Nature et randonnée'],
    ['SAHARA_DESERT', 'Sahara et désert'], ['LUXURY_SPA', 'Luxe et spa'],
  ];
  const optionTexts = (selector: string) =>
    [...el().querySelectorAll<HTMLOptionElement>(`${selector} option`)].map((o) => o.textContent!.trim());
  /** Selects an option by its visible label (the options use ngValue, not plain string values). */
  const choose = (selector: string, label: string) => {
    const select = el().querySelector<HTMLSelectElement>(selector)!;
    select.selectedIndex = [...select.options].findIndex((o) => o.textContent!.trim() === label);
    select.dispatchEvent(new Event('change'));
  };

  it('shows the theme and standing selectors with accessible labels, the help text, and "Non précisé" selected', async () => {
    await open(true);

    for (const [id, label] of [['assistant-theme', 'Thème du voyage'], ['assistant-standing', 'Standing de l’hébergement']]) {
      const select = el().querySelector<HTMLSelectElement>(`#${id}`)!;
      expect(select.tagName).toBe('SELECT');
      expect(el().querySelector(`label[for="${id}"]`)!.textContent).toContain(label);
      expect(select.selectedOptions[0].textContent!.trim()).toBe('Non précisé');
      expect(select.getAttribute('aria-describedby')).toContain('assistant-criteria-hint');
    }
    expect(el().querySelector('#assistant-criteria-hint')!.textContent).toContain('Ces critères orientent le choix des services sans en exclure d’autres.');
    expect(el().querySelector('[data-testid="assistant-standing-hint"]')).toBeNull();
    choose('#assistant-standing', 'Standard');
    await stable();
    expect(el().querySelector('[data-testid="assistant-standing-hint"]')!.textContent).toContain('Aucun critère d’hébergement particulier.');
    expect(el().querySelector('#assistant-standing')!.getAttribute('aria-describedby')).toBe('assistant-criteria-hint assistant-standing-hint');
  });

  it('lists exactly the seven API themes, in order, after "Non précisé"', async () => {
    await open(true);
    expect(optionTexts('#assistant-theme')).toEqual(['Non précisé', ...THEMES.map(([, label]) => label)]);
    expect(Object.entries(THEME_LABELS)).toEqual(THEMES);
  });

  it('lists exactly the two standings, in order, after "Non précisé"', async () => {
    await open(true);
    expect(optionTexts('#assistant-standing')).toEqual(['Non précisé', 'Standard', 'Riad de luxe']);
    expect(Object.entries(STANDING_LABELS)).toEqual([['STANDARD', 'Standard'], ['LUXURY_RIAD', 'Riad de luxe']]);
  });

  it('uses exactly the theme labels of the server advisories (AssistantAdvisories.label)', () => {
    const source = advisoriesSource as string;
    const block = source.slice(source.indexOf('static String label(TravelTheme theme)'));
    const server = [...block.matchAll(/case (\w+) -> "([^"]+)";/g)].map((m) => [m[1], m[2]]);
    expect(server).toEqual(THEMES);
    expect(Object.entries(THEME_LABELS)).toEqual(server);
  });

  it('sends a null theme and standing when nothing is chosen (historical behaviour)', async () => {
    await open(true);
    const req = await fillAndGenerate();
    expect(req.request.body).toEqual(expect.objectContaining({ theme: null, standing: null }));
    flush(req, plan());
    await stable();
    expect(text()).toContain('Programme proposé');
  });

  it('sends the chosen theme and standing to /plan', async () => {
    await open(true);
    choose('#assistant-theme', 'Sahara et désert');
    choose('#assistant-standing', 'Riad de luxe');
    const req = await fillAndGenerate();
    expect(req.request.body).toEqual(expect.objectContaining({ theme: 'SAHARA_DESERT', standing: 'LUXURY_RIAD', days: 2, currency: 'MAD' }));
    flush(req, plan());
    await stable();
  });

  it('keeps the generated plan parameters for /estimate, the rate confirmation and the save, whatever the form says now', async () => {
    const used = { ...USED, budget: 1000, currency: 'EUR' as const, theme: 'HISTORY_HERITAGE' as const, standing: 'STANDARD' as const };
    await open(true);
    set('#assistant-currency', 'EUR');
    choose('#assistant-theme', 'Histoire et patrimoine');
    choose('#assistant-standing', 'Standard');
    const req = await fillAndGenerate();
    expect(req.request.body).toEqual(expect.objectContaining({ theme: 'HISTORY_HERITAGE', standing: 'STANDARD' }));
    flush(req, euroPlan({ parameters: used, advisories: [{ code: 'PREFERENCE_UNAVAILABLE', message: 'Aucun service du catalogue ne correspond au thème « Histoire et patrimoine » pour votre séjour à cette destination.' }] }));
    await stable();

    // The form is hidden while a plan is shown, but keeps its values: change them anyway (as a later edit of the form
    // would) and check that the plan's own parameters are still the ones re-checked and saved.
    const form = (harness.routeDebugElement!.componentInstance as { form: { patchValue(v: object): void; getRawValue(): { theme: unknown; standing: unknown } } }).form;
    form.patchValue({ theme: 'LUXURY_SPA', standing: null });
    expect(form.getRawValue()).toEqual(expect.objectContaining({ theme: 'LUXURY_SPA', standing: null }));
    await stable();
    expect(text()).toContain('Histoire et patrimoine'); // the advisory stays displayed

    button('Retirer').click();
    await stable();
    const edit = http.expectOne(`${API}/assistant/estimate`);
    expect(edit.request.body.parameters).toEqual(used);
    flush(edit, euroPlan({ parameters: used }));
    await stable();

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    const check = http.expectOne(`${API}/assistant/estimate`);
    expect(check.request.body.parameters).toEqual(used);
    flush(check, euroPlan({ parameters: used, exchangeRate: 0.0912, estimatedTotal: 100.32 })); // the rate changed
    await stable();
    expect(el().querySelector('[data-testid="assistant-rate-change"]')).not.toBeNull();
    button('Enregistrer avec les nouveaux montants').click();
    await stable();

    const save = http.expectOne(`${API}/assistant/itineraries`);
    expect(save.request.body.itinerary).toEqual(expect.objectContaining({ theme: 'HISTORY_HERITAGE', standing: 'STANDARD', currency: 'EUR', budget: 1000 }));
    flush(save, { id: 47 });
    await stable();
    expect(TestBed.inject(Router).url).toBe('/planner/47');
  });
});
