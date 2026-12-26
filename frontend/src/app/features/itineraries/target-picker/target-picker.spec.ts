import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { environment } from '../../../../environments/environment';
import { page } from '../../catalog/accommodations/accommodation.testing';
import { PickedTarget, TargetPicker } from './target-picker';

const API = environment.apiBaseUrl;
const listing = (id: number, name: string, city: string) => ({ id, name, destination: { id: 1, name: city, city, region: 'Région' } });
const town = (id: number, name: string) => ({ id, name, city: name, region: 'Région' });

describe('TargetPicker', () => {
  let fixture: ComponentFixture<TargetPicker>;
  let http: HttpTestingController;
  let picks: PickedTarget[];

  const el = () => fixture.nativeElement as HTMLElement;
  const stable = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const button = (label: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim().startsWith(label))!;
  const typeTerm = (value: string) => {
    const input = el().querySelector<HTMLInputElement>('#picker-term')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const flush = (req: TestRequest, body: unknown) => req.flush(body as Parameters<TestRequest['flush']>[0]);
  const resultNames = () => [...el().querySelectorAll('ul li span.font-medium')].map((n) => n.textContent!.trim());
  const choices = () => [...el().querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.textContent!.trim().startsWith('Choisir'));
  const cityNotice = () => el().querySelector('[data-testid="picker-city-changed"]');
  const setCity = async (id: number | null) => {
    fixture.componentRef.setInput('destinationId', id);
    await stable();
  };
  /** Searches the given type with the given name; returns the request sent. */
  const search = async (kind: string, term: string, url: string) => {
    button(kind).click();
    typeTerm(term);
    await stable();
    button('Rechercher').click();
    await stable();
    return http.expectOne((r) => r.url === url);
  };
  /** Calls the (protected) choice of a result, as the « Choisir » button does. */
  const choose = (result: PickedTarget) => (fixture.componentInstance as unknown as { choose(r: PickedTarget): void }).choose(result);

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TargetPicker);
    picks = [];
    fixture.componentInstance.picked.subscribe((p) => picks.push(p));
    fixture.componentRef.setInput('destinationId', 4);
    await stable();
  });

  afterEach(() => http.verify());

  it.each([
    ['Hébergement', 'accommodations'],
    ['Restaurant', 'restaurants'],
    ['Activité', 'activities'],
    ['Événement', 'events'],
  ])('sends the destinationId of the city for the type %s', async (kind, resource) => {
    const req = await search(kind, 'dar', `${API}/${resource}`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.toString()).toBe('name=dar&destinationId=4&page=0&size=8&sort=name,asc');
    flush(req, page([listing(30, 'Dar Souiri', 'Essaouira')]));
    await stable();
    expect(resultNames()).toEqual(['Dar Souiri']);
  });

  it('searches destinations in the whole of Morocco, with or without a name, never by city', async () => {
    const all = await search('Destination', '', `${API}/destinations`);
    expect(all.request.params.toString()).toBe('page=0&size=8&sort=name,asc');
    expect(all.request.params.has('destinationId')).toBe(false);
    flush(all, page([town(3, 'Fès'), town(9, 'Tanger')]));
    await stable();
    expect(resultNames()).toEqual(['Fès', 'Tanger']);

    const named = await search('Destination', 'fès', `${API}/destinations/search`);
    expect(named.request.params.toString()).toBe('name=f%C3%A8s&page=0&size=8&sort=name,asc');
    expect(named.request.params.has('destinationId')).toBe(false);
    flush(named, page([town(3, 'Fès')]));
    await stable();
    button('Choisir').click();
    expect(picks).toEqual([{ kind: 'destination', id: 3, name: 'Fès', place: 'Fès, Région' }]);
  });

  it('clears the results when the city changes, with a polite message, keeping the type and the name, without searching', async () => {
    flush(await search('Restaurant', 'dar', `${API}/restaurants`), page([listing(30, 'Dar Souiri', 'Essaouira')]));
    await stable();
    expect(choices()).toHaveLength(1);

    await setCity(3);
    expect(resultNames()).toEqual([]);
    expect(choices()).toHaveLength(0); // nothing of the previous city can be chosen
    expect(cityNotice()?.textContent?.trim()).toBe('La ville a changé : relancez la recherche.');
    expect(cityNotice()?.closest('[aria-live="polite"]')).not.toBeNull();
    expect(el().querySelector<HTMLInputElement>('#picker-term')!.value).toBe('dar');
    expect(button('Restaurant').getAttribute('aria-pressed')).toBe('true');
    http.expectNone(() => true); // no automatic search

    // A city without results never shows those of the previous one.
    button('Rechercher').click();
    await stable();
    const again = http.expectOne(`${API}/restaurants?name=dar&destinationId=3&page=0&size=8&sort=name,asc`);
    expect(cityNotice()).toBeNull();
    flush(again, page([]));
    await stable();
    expect(el().textContent).toContain('Aucun résultat');
    expect(resultNames()).toEqual([]);
  });

  it('also clears the destination results when the city changes (one behaviour for every type)', async () => {
    flush(await search('Destination', '', `${API}/destinations`), page([town(3, 'Fès')]));
    await stable();
    await setCity(9);
    expect(resultNames()).toEqual([]);
    expect(cityNotice()).not.toBeNull();
  });

  it('cancels a search in progress when the city changes: its late answer cannot be shown', async () => {
    const late = await search('Activité', 'surf', `${API}/activities`);
    expect(el().textContent).toContain('Recherche…');
    await setCity(3);
    expect(late.cancelled).toBe(true);
    expect(el().textContent).not.toContain('Recherche…');
    expect(cityNotice()).not.toBeNull();
    expect(resultNames()).toEqual([]);
  });

  it('keeps only the results of the last search when two searches follow each other', async () => {
    const first = await search('Restaurant', 'dar', `${API}/restaurants`);
    typeTerm('café');
    await stable();
    button('Rechercher').click();
    await stable();
    expect(first.cancelled).toBe(true); // an older answer can no longer replace the newer one
    const second = http.expectOne((r) => r.url === `${API}/restaurants` && r.params.get('name') === 'café');
    flush(second, page([listing(31, 'Café Clock', 'Essaouira')]));
    await stable();
    expect(resultNames()).toEqual(['Café Clock']);
  });

  it('cancels the search in progress when the type changes', async () => {
    const late = await search('Restaurant', 'dar', `${API}/restaurants`);
    button('Activité').click();
    await stable();
    expect(late.cancelled).toBe(true);
    expect(el().textContent).not.toContain('Recherche…');
    expect(resultNames()).toEqual([]);
    expect(button('Activité').getAttribute('aria-pressed')).toBe('true');
    expect(cityNotice()).toBeNull(); // the city did not change
  });

  it('refuses a result searched in a previous city, even before the screen is refreshed', async () => {
    flush(await search('Restaurant', 'dar', `${API}/restaurants`), page([listing(30, 'Dar Souiri', 'Essaouira')]));
    await stable();
    const old: PickedTarget = { kind: 'restaurant', id: 30, name: 'Dar Souiri', place: 'Essaouira, Région' };
    expect(resultNames()).toEqual(['Dar Souiri']);

    fixture.componentRef.setInput('destinationId', 3); // new city, results not cleared yet
    const shown = (fixture.componentInstance as unknown as { state(): { results?: PickedTarget[] } }).state().results!;
    choose(shown[0]);
    expect(picks).toEqual([]);
    choose(old); // not one of the results shown either
    expect(picks).toEqual([]);
    await stable();
    expect(resultNames()).toEqual([]);
    expect(cityNotice()).not.toBeNull();
  });

  it('emits a result of the current city', async () => {
    flush(await search('Hébergement', '', `${API}/accommodations`), page([listing(40, 'Riad Mimouna', 'Essaouira')]));
    await stable();
    button('Choisir').click();
    expect(picks).toEqual([{ kind: 'accommodation', id: 40, name: 'Riad Mimouna', place: 'Essaouira, Région' }]);
  });

  it('cancels the search in progress when the component is destroyed (editor closed)', async () => {
    const late = await search('Événement', '', `${API}/events`);
    fixture.destroy();
    expect(late.cancelled).toBe(true);
  });

  it('works as before without any city: nothing cleared, no filter on the listings', async () => {
    const free = TestBed.createComponent(TargetPicker);
    const host = () => free.nativeElement as HTMLElement;
    free.detectChanges();
    await free.whenStable();
    [...host().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === 'Restaurant')!.click();
    free.detectChanges();
    [...host().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent!.trim() === 'Rechercher')!.click();
    free.detectChanges();
    const req = http.expectOne((r) => r.url === `${API}/restaurants`);
    expect(req.request.params.toString()).toBe('page=0&size=8&sort=name,asc');
    flush(req, page([listing(30, 'Dar Yacout', 'Marrakech')]));
    free.detectChanges();
    await free.whenStable();
    free.detectChanges();
    expect(host().querySelector('[data-testid="picker-city-changed"]')).toBeNull();
    expect(host().textContent).toContain('Dar Yacout');
    free.destroy();
  });
});
