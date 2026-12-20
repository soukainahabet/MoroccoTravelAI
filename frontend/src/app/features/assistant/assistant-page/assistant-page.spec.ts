import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../environments/environment';
import { AssistantPlan } from '../../../core/api/assistant';
import AssistantPage from './assistant-page';

const API = environment.apiBaseUrl;
const destination = { id: 4, name: 'Essaouira', description: '', city: 'Essaouira', region: 'Marrakech-Safi', category: 'BEACH', imageUrl: null, latitude: null, longitude: null, createdAt: '', updatedAt: '' };

@Component({ template: '' })
class Blank {}

function plan(overrides: Partial<AssistantPlan> = {}): AssistantPlan {
  return {
    status: 'PLAN', questions: [], summary: 'Deux jours au bord de l’océan.', rationale: 'Rythme calme.',
    destination: { id: 4, name: 'Essaouira', city: 'Essaouira', region: 'Marrakech-Safi' },
    startDate: '2099-01-10', endDate: '2099-01-11', travelerCount: 2, budget: 1000,
    estimatedTotal: 1100, costComplete: true, withinBudget: false,
    days: [
      {
        dayNumber: 1, date: '2099-01-10', title: 'Arrivée', estimatedCost: 800, steps: [
          { listingId: 10, type: 'ACCOMMODATION', name: 'Riad Mogador', imageUrl: null, startTime: '15:00:00', durationMinutes: 60, mealType: null, note: 'Installation', unitPrice: 500, priceUnit: 'PER_NIGHT', estimatedCost: 500 },
          { listingId: 11, type: 'RESTAURANT', name: 'Chez Sam', imageUrl: null, startTime: '20:00', durationMinutes: 90, mealType: 'DINNER', note: null, unitPrice: 150, priceUnit: 'AVERAGE_PER_PERSON', estimatedCost: 300 },
        ],
      },
      {
        dayNumber: 2, date: '2099-01-11', title: 'Plage', estimatedCost: 300, steps: [
          { listingId: 12, type: 'ACTIVITY', name: 'Surf', imageUrl: null, startTime: '10:00', durationMinutes: 120, mealType: null, note: null, unitPrice: 150, priceUnit: 'PER_PERSON', estimatedCost: 300 },
        ],
      },
    ],
    warnings: ['Estimation indicative.'], provider: 'Anthropic Claude', model: 'claude-opus-5-5',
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

  it('displays the verified plan, recomputes the total after edits and saves it', async () => {
    await open(true);
    const req = await fillAndGenerate();
    expect(req.request.body).toEqual(expect.objectContaining({ destinationId: 4, startDate: '2099-01-10', days: 2, budget: 1000, travelerProfile: 'COUPLE', travelerCount: 2 }));
    flush(req, plan());
    await stable();

    expect(text()).toContain('Programme proposé');
    expect(text()).toContain('Riad Mogador');
    expect(text()).toContain('Dépassement du budget');

    button('Retirer').click(); // removes the riad (500 MAD)
    await stable();
    expect(text()).not.toContain('Riad Mogador');
    expect(text()).toContain('Dans le budget');

    button('Enregistrer dans mes itinéraires').click();
    await stable();
    const save = http.expectOne(`${API}/assistant/itineraries`);
    expect(save.request.body.itinerary).toEqual(expect.objectContaining({ title: 'Séjour à Essaouira', startDate: '2099-01-10', endDate: '2099-01-11', mainDestinationId: 4, travelerCount: 2, budget: 1000 }));
    expect(save.request.body.items).toEqual([
      { destinationId: null, listingId: 11, visitDate: '2099-01-10', startTime: '20:00', durationMinutes: 90, mealType: 'DINNER', notes: null },
      { destinationId: null, listingId: 12, visitDate: '2099-01-11', startTime: '10:00', durationMinutes: 120, mealType: null, notes: null },
    ]);
    flush(save, { id: 40 });
    await stable();
    expect(TestBed.inject(Router).url).toBe('/planner/40');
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
});
