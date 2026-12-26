import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DESTINATION_CATEGORY_LABELS } from '../../../core/api/destination-category';
import { DestinationListParams, SORT_OPTIONS } from '../destination-url';
import { DestinationFilters } from './destination-filters';

@Component({
  imports: [DestinationFilters],
  template: `<mt-destination-filters [params]="params()" (paramsChange)="emitted.push($event)" />`,
})
class Host {
  readonly params = signal<DestinationListParams>({ query: {}, sort: 'name,asc', page: 1 });
  readonly emitted: DestinationListParams[] = [];
}

describe('DestinationFilters', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let element: HTMLElement;

  const nameInput = () => element.querySelector<HTMLInputElement>('#destination-filter-name')!;
  const categorySelect = () => element.querySelector<HTMLSelectElement>('#destination-filter-category')!;
  const sortSelect = () => element.querySelector<HTMLSelectElement>('#destination-filter-sort')!;
  const chips = () => [...element.querySelectorAll<HTMLButtonElement>('li button')];
  const resetButton = () =>
    [...element.querySelectorAll('button')].find((b) => b.textContent?.includes('Réinitialiser les filtres'));
  const last = () => host.emitted.at(-1);

  const setParams = async (params: DestinationListParams) => {
    host.params.set(params);
    await fixture.whenStable();
  };
  const choose = (select: HTMLSelectElement, value: string) => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('labels every control', () => {
    for (const id of ['destination-filter-name', 'destination-filter-category', 'destination-filter-sort']) {
      expect(element.querySelector(`label[for="${id}"]`), id).toBeTruthy();
    }
    expect(element.querySelector('form')?.getAttribute('role')).toBe('search');
  });

  it('offers all backend categories and the four sort options', () => {
    expect([...categorySelect().options].map((o) => o.value)).toEqual(['', ...Object.keys(DESTINATION_CATEGORY_LABELS)]);
    expect([...sortSelect().options].map((o) => [o.value, o.textContent?.trim()])).toEqual(
      SORT_OPTIONS.map((o) => [o.value, o.label]),
    );
  });

  it('submits the trimmed name (Enter or button) and goes back to page 1', async () => {
    await setParams({ query: { category: 'BEACH' }, sort: 'city,asc', page: 4 });
    nameInput().value = '  essa ';
    nameInput().dispatchEvent(new Event('input'));

    element.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();

    expect(last()).toEqual({ query: { category: 'BEACH', name: 'essa' }, sort: 'city,asc', page: 1 });
  });

  it('removes the name criterion when the field is submitted empty', () => {
    nameInput().value = '   ';
    nameInput().dispatchEvent(new Event('input'));
    element.querySelector('form')!.dispatchEvent(new Event('submit'));

    expect(last()?.query.name).toBeUndefined();
  });

  it('applies the category immediately, and "Toutes les catégories" removes it', async () => {
    await setParams({ query: {}, sort: 'name,asc', page: 3 });

    choose(categorySelect(), 'DESERT');
    expect(last()).toEqual({ query: { category: 'DESERT' }, sort: 'name,asc', page: 1 });

    choose(categorySelect(), '');
    expect(last()?.query.category).toBeUndefined();
  });

  it('changes the sort and goes back to page 1', async () => {
    await setParams({ query: { city: 'Fès' }, sort: 'name,asc', page: 2 });

    choose(sortSelect(), 'createdAt,desc');

    expect(last()).toEqual({ query: { city: 'Fès' }, sort: 'createdAt,desc', page: 1 });
  });

  it('reflects the URL state in the controls', async () => {
    await setParams({ query: { name: 'marr', category: 'CITY' }, sort: 'city,asc', page: 1 });

    expect(nameInput().value).toBe('marr');
    expect(categorySelect().value).toBe('CITY');
    expect(sortSelect().value).toBe('city,asc');

    await setParams({ query: {}, sort: 'name,asc', page: 1 });
    expect(nameInput().value).toBe('');
    expect(categorySelect().value).toBe('');
  });

  it('shows no active filter and no reset button without criteria', () => {
    expect(chips()).toHaveLength(0);
    expect(resetButton()).toBeUndefined();
  });

  it('lists the active filters and removes them one by one', async () => {
    await setParams({
      query: { name: 'marr', category: 'MEDINA', city: 'Fès', region: 'Fès-Meknès' },
      sort: 'city,asc',
      page: 2,
    });

    expect(chips().map((c) => c.textContent?.trim())).toEqual([
      'Nom : marr',
      'Catégorie : Médina',
      'Ville : Fès',
      'Région : Fès-Meknès',
    ]);
    expect(chips()[2].getAttribute('aria-label')).toBe('Retirer le filtre Ville : Fès');

    chips()[2].click();

    expect(last()).toEqual({
      query: { name: 'marr', category: 'MEDINA', city: undefined, region: 'Fès-Meknès' },
      sort: 'city,asc',
      page: 1,
    });
  });

  it('resets every filter but keeps the sort', async () => {
    await setParams({ query: { name: 'marr', region: 'Souss-Massa' }, sort: 'createdAt,desc', page: 5 });

    resetButton()!.click();

    expect(last()).toEqual({ query: {}, sort: 'createdAt,desc', page: 1 });
  });
});
