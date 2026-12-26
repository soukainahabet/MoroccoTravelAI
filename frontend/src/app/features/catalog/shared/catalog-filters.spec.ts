import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Destination } from '../../../core/api/destination';
import { EVENT_URL } from '../events/event-config';
import { ACTIVITY_URL } from '../activities/activity-config';
import { CatalogFilters } from './catalog-filters';
import { CatalogListParams, CatalogUrlConfig } from './catalog-url';

@Component({
  imports: [CatalogFilters],
  template: `<mt-catalog-filters
    searchLabel="Rechercher un événement"
    [config]="config()"
    [params]="params()"
    [destinations]="destinations"
    (paramsChange)="emitted.push($event)"
  />`,
})
class Host {
  readonly config = signal<CatalogUrlConfig>(EVENT_URL);
  readonly params = signal<CatalogListParams>({ query: {}, sort: 'startDate,asc', page: 4 });
  readonly destinations = [{ id: 4, name: 'Essaouira' } as Destination];
  readonly emitted: CatalogListParams[] = [];
}

describe('CatalogFilters', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let element: HTMLElement;

  const field = <T extends HTMLElement>(key: string) => element.querySelector<T>(`#catalog-filter-${key}`)!;
  const type = (key: string, value: string) => {
    const input = field<HTMLInputElement>(key);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const choose = (key: string, value: string) => {
    const select = field<HTMLSelectElement>(key);
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  const submit = async () => {
    element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
  };
  const last = () => host.emitted.at(-1);
  const chips = () => [...element.querySelectorAll<HTMLButtonElement>('li button')].map((b) => b.textContent?.trim());

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('generates a labelled control per field, typed fields in the search form', () => {
    for (const key of ['name', 'from', 'to', 'destinationId', 'eventCategory', 'sort']) {
      expect(element.querySelector(`label[for="catalog-filter-${key}"]`), key).toBeTruthy();
    }
    expect(element.querySelector('form')?.getAttribute('aria-label')).toBe('Rechercher un événement');
    expect(field<HTMLInputElement>('from').type).toBe('date');
    expect([...field<HTMLSelectElement>('destinationId').options].map((o) => o.textContent?.trim())).toEqual([
      'Toutes les destinations',
      'Essaouira',
    ]);
  });

  it('submits the typed fields together, back to page 1', async () => {
    type('name', ' Gnaoua ');
    type('from', '2027-06-01');
    await submit();

    expect(last()).toEqual({ query: { name: 'Gnaoua', from: '2027-06-01', to: undefined }, sort: 'startDate,asc', page: 1 });
  });

  it('refuses an end date before the start date, with an alert', async () => {
    type('from', '2027-06-10');
    type('to', '2027-06-01');
    await submit();

    expect(host.emitted).toHaveLength(0);
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('postérieure ou égale');
  });

  it('flags an invalid price on its field', async () => {
    host.config.set(ACTIVITY_URL);
    host.params.set({ query: {}, sort: 'name,asc', page: 1 });
    await fixture.whenStable();
    type('maxPrice', 'gratuit');
    await submit();

    expect(host.emitted).toHaveLength(0);
    const input = field<HTMLInputElement>('maxPrice');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(element.querySelector(`#${input.getAttribute('aria-describedby')}`)?.textContent).toContain('montant positif');
  });

  it('applies selects and sort immediately', () => {
    choose('eventCategory', 'MOUSSEM');
    expect(last()).toMatchObject({ query: { eventCategory: 'MOUSSEM' }, page: 1 });
    choose('destinationId', '4');
    expect(last()?.query['destinationId']).toBe(4);
    choose('sort', 'name,asc');
    expect(last()).toMatchObject({ sort: 'name,asc', page: 1 });
  });

  it('shows removable chips (destination by name) and resets', async () => {
    host.params.set({ query: { destinationId: 4, from: '2027-06-01', eventCategory: 'CONCERT' }, sort: 'startDate,asc', page: 2 });
    await fixture.whenStable();

    expect(chips()).toEqual(['À partir du 1 juin 2027', 'Destination : Essaouira', 'Concert']);
    expect(field<HTMLInputElement>('from').value).toBe('2027-06-01');
    element.querySelector<HTMLButtonElement>('li button')!.click();
    expect(last()?.query).toEqual({ destinationId: 4, from: undefined, eventCategory: 'CONCERT' });
    [...element.querySelectorAll('button')].find((b) => b.textContent?.includes('Réinitialiser'))!.click();
    expect(last()).toEqual({ query: {}, sort: 'startDate,asc', page: 1 });
  });
});
