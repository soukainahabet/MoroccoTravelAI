import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Destination } from '../../../../core/api/destination';
import { ACCOMMODATION_TYPE_LABELS } from '../../../../core/api/listing';
import { AccommodationListParams, SORT_OPTIONS } from '../accommodation-url';
import { AccommodationFilters } from './accommodation-filters';

const destination = (id: number, name: string): Destination => ({
  id,
  name,
  description: '',
  city: name,
  region: 'Région',
  category: 'CITY',
  imageUrl: null,
  latitude: null,
  longitude: null,
  createdAt: '',
  updatedAt: '',
});

@Component({
  imports: [AccommodationFilters],
  template: `<mt-accommodation-filters
    [params]="params()"
    [destinations]="destinations()"
    [destinationsUnavailable]="unavailable()"
    (paramsChange)="emitted.push($event)"
  />`,
})
class Host {
  readonly params = signal<AccommodationListParams>({ query: {}, sort: 'name,asc', page: 3 });
  readonly destinations = signal<Destination[]>([destination(1, 'Chefchaouen'), destination(2, 'Essaouira')]);
  readonly unavailable = signal(false);
  readonly emitted: AccommodationListParams[] = [];
}

describe('AccommodationFilters', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let element: HTMLElement;

  const byId = <T extends HTMLElement>(id: string) => element.querySelector<T>(`#${id}`)!;
  const chips = () => [...element.querySelectorAll<HTMLButtonElement>('li button')];
  const last = () => host.emitted.at(-1);
  const stable = () => fixture.whenStable();
  const choose = (id: string, value: string) => {
    const select = byId<HTMLSelectElement>(id);
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  const type = (id: string, value: string) => {
    const input = byId<HTMLInputElement>(id);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = () => element.querySelector('form')!.dispatchEvent(new Event('submit'));

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    element = fixture.nativeElement;
    await stable();
  });

  it('labels every control and offers the backend values', () => {
    const ids = ['name', 'max-price', 'destination', 'type', 'stars', 'sort'].map((key) => `accommodation-filter-${key}`);
    for (const id of ids) {
      expect(element.querySelector(`label[for="${id}"]`), id).toBeTruthy();
    }
    expect([...byId<HTMLSelectElement>('accommodation-filter-type').options].map((o) => o.value)).toEqual([
      '',
      ...Object.keys(ACCOMMODATION_TYPE_LABELS),
    ]);
    expect([...byId<HTMLSelectElement>('accommodation-filter-stars').options].map((o) => o.value)).toEqual(['', '1', '2', '3', '4', '5']);
    expect([...byId<HTMLSelectElement>('accommodation-filter-sort').options].map((o) => o.value)).toEqual(SORT_OPTIONS.map((o) => o.value));
    expect([...byId<HTMLSelectElement>('accommodation-filter-destination').options].map((o) => o.textContent?.trim())).toEqual([
      'Toutes les destinations',
      'Chefchaouen',
      'Essaouira',
    ]);
  });

  it('submits the name and the maximum price together, back to page 1', async () => {
    type('accommodation-filter-name', '  Dar  ');
    type('accommodation-filter-max-price', '750,50');
    submit();

    expect(last()).toEqual({ query: { name: 'Dar', maxPrice: 750.5 }, sort: 'name,asc', page: 1 });
  });

  it('writes decimal prices the French way, in the field and in the chip', async () => {
    host.params.set({ query: { maxPrice: 750.5 }, sort: 'name,asc', page: 1 });
    await stable();

    expect(byId<HTMLInputElement>('accommodation-filter-max-price').value).toBe('750,5');
    expect(chips()[0].textContent?.trim().replace(/\s/g, ' ')).toBe('Jusqu’à 750,50 MAD / nuit');
  });

  it('refuses an invalid price with an accessible message, without emitting', async () => {
    type('accommodation-filter-max-price', 'cher');
    submit();
    await stable();

    expect(host.emitted).toHaveLength(0);
    const input = byId<HTMLInputElement>('accommodation-filter-max-price');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(byId(input.getAttribute('aria-describedby')!).textContent).toContain('montant positif');
  });

  it('emits the destination, type, minimum stars and sort chosen', () => {
    choose('accommodation-filter-destination', '2');
    expect(last()?.query.destinationId).toBe(2);
    choose('accommodation-filter-type', 'DESERT_CAMP');
    expect(last()?.query.accommodationType).toBe('DESERT_CAMP');
    choose('accommodation-filter-stars', '4');
    expect(last()?.query.minStars).toBe(4);
    choose('accommodation-filter-sort', 'pricePerNight,desc');
    expect(last()).toMatchObject({ sort: 'pricePerNight,desc', page: 1 });
  });

  it('shows the active filters as removable chips, with the destination name', async () => {
    host.params.set({
      query: { name: 'Dar', destinationId: 1, accommodationType: 'RIAD', minStars: 3, maxPrice: 1200 },
      sort: 'name,asc',
      page: 2,
    });
    await stable();

    expect(chips().map((c) => c.textContent?.trim().replace(/\s/g, ' '))).toEqual([
      'Nom : Dar',
      'Destination : Chefchaouen',
      'Type : Riad',
      '3 étoiles et plus',
      'Jusqu’à 1 200 MAD / nuit',
    ]);
    expect(byId<HTMLInputElement>('accommodation-filter-max-price').value).toBe('1200');

    chips()[1].click();
    expect(last()?.query).toEqual({ name: 'Dar', destinationId: undefined, accommodationType: 'RIAD', minStars: 3, maxPrice: 1200 });

    [...element.querySelectorAll('button')].find((b) => b.textContent?.includes('Réinitialiser'))!.click();
    expect(last()).toEqual({ query: {}, sort: 'name,asc', page: 1 });
  });

  it('keeps a destination from the URL selectable when it is not in the list', async () => {
    host.params.set({ query: { destinationId: 99 }, sort: 'name,asc', page: 1 });
    await stable();

    const select = byId<HTMLSelectElement>('accommodation-filter-destination');
    expect(select.selectedOptions[0].textContent?.trim()).toBe('n° 99');
  });

  it('disables the destination filter when the list cannot be loaded', async () => {
    host.destinations.set([]);
    host.unavailable.set(true);
    await stable();

    const select = byId<HTMLSelectElement>('accommodation-filter-destination');
    expect(select.disabled).toBe(true);
    expect(byId(select.getAttribute('aria-describedby')!).textContent).toContain('indisponible');
  });
});
