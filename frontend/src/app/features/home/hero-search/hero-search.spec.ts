import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TravelTheme } from '../home.data';
import { HeroSearch } from './hero-search';

@Component({
  imports: [HeroSearch],
  template: `<mt-hero-search [(query)]="query" [(theme)]="theme" (submitted)="submits = submits + 1" />`,
})
class Host {
  readonly query = signal('');
  readonly theme = signal<TravelTheme | null>(null);
  submits = 0;
}

describe('HeroSearch', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let element: HTMLElement;

  const input = () => element.querySelector<HTMLInputElement>('#hero-search-name')!;
  const select = () => element.querySelector<HTMLSelectElement>('#hero-search-theme')!;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('labels both fields and exposes a search landmark tied to the results', () => {
    expect(element.querySelector('form')?.getAttribute('role')).toBe('search');
    expect(element.querySelector('label[for="hero-search-name"]')?.textContent?.trim()).toBe('Destination');
    expect(element.querySelector('label[for="hero-search-theme"]')?.textContent?.trim()).toBe('Envie');
    expect(input().getAttribute('aria-controls')).toBe('home-destinations-results');
  });

  it('offers the four travel themes plus "all"', () => {
    expect([...select().options].map((o) => o.value)).toEqual(['', 'culture', 'nature', 'adventure', 'beaches']);
    expect([...select().options].map((o) => o.textContent?.trim())).toEqual([
      'Toutes les envies',
      'Culture',
      'Nature',
      'Aventure',
      'Plages',
    ]);
  });

  it('updates the query as the user types', () => {
    input().value = 'dunes';
    input().dispatchEvent(new Event('input'));

    expect(host.query()).toBe('dunes');
  });

  it('updates the theme, and maps "all" back to null', () => {
    select().value = 'beaches';
    select().dispatchEvent(new Event('change'));
    expect(host.theme()).toBe('beaches');

    select().value = '';
    select().dispatchEvent(new Event('change'));
    expect(host.theme()).toBeNull();
  });

  it('reflects criteria set from outside (suggestions, category cards)', async () => {
    host.query.set('Surf');
    host.theme.set('adventure');
    await fixture.whenStable();

    expect(input().value).toBe('Surf');
    expect(select().value).toBe('adventure');
  });

  it('emits on submit without reloading the page', () => {
    const event = new Event('submit', { cancelable: true });
    element.querySelector('form')!.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(host.submits).toBe(1);
  });
});
