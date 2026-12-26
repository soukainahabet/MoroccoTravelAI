import { ChangeDetectionStrategy, Component, computed, ElementRef, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { HomeDashboard } from './dashboard/home-dashboard';
import { HeroSearch } from './hero-search/hero-search';
import { filterDestinations } from './home-search';
import {
  BENEFITS,
  EXPERIENCES,
  HERO_IMAGE,
  PHOTO_CREDITS,
  POPULAR_DESTINATIONS,
  TRAVEL_THEMES,
  TravelTheme,
} from './home.data';

/** Quick searches offered under the hero search bar. */
const SUGGESTIONS = ['Médina', 'Dunes', 'Surf', 'Randonnée'] as const;

/**
 * Public homepage: a dashboard (greeting, quick access, upcoming events from the API) under the hero, then
 * editorial content where the search filters the destinations shown on the page.
 */
@Component({
  selector: 'mt-home',
  imports: [RouterLink, HeroSearch, HomeDashboard],
  templateUrl: './home.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Home {
  protected readonly hero = HERO_IMAGE;
  protected readonly themes = TRAVEL_THEMES;
  protected readonly experiences = EXPERIENCES;
  protected readonly benefits = BENEFITS;
  protected readonly credits = PHOTO_CREDITS;
  protected readonly suggestions = SUGGESTIONS;
  protected readonly totalDestinations = POPULAR_DESTINATIONS.length;

  protected readonly themeLabels = Object.fromEntries(TRAVEL_THEMES.map((t) => [t.id, t.label])) as Record<
    TravelTheme,
    string
  >;
  protected readonly themeCounts = Object.fromEntries(
    TRAVEL_THEMES.map((t) => [t.id, POPULAR_DESTINATIONS.filter((d) => d.themes.includes(t.id)).length]),
  ) as Record<TravelTheme, number>;

  /** Search criteria, shared with the hero search bar. */
  protected readonly query = signal('');
  protected readonly theme = signal<TravelTheme | null>(null);

  protected readonly results = computed(() => filterDestinations(POPULAR_DESTINATIONS, this.query(), this.theme()));
  protected readonly isFiltered = computed(() => this.query().trim() !== '' || this.theme() !== null);
  protected readonly trimmedQuery = computed(() => this.query().trim());

  private readonly destinationsSection = viewChild.required<ElementRef<HTMLElement>>('destinationsSection');

  /** Theme chips of the destinations section: filter in place. */
  protected setTheme(theme: TravelTheme | null): void {
    this.theme.set(theme);
  }

  /** Category cards: show that theme's destinations (the free text is cleared so the theme applies alone). */
  protected exploreTheme(theme: TravelTheme): void {
    this.query.set('');
    this.theme.set(theme);
    this.showResults();
  }

  protected applySuggestion(query: string): void {
    this.query.set(query);
    this.theme.set(null);
    this.showResults();
  }

  protected resetSearch(): void {
    this.query.set('');
    this.theme.set(null);
  }

  /** Brings the destinations section into view (instantly when the user prefers reduced motion). */
  protected showResults(): void {
    const section = this.destinationsSection().nativeElement;
    const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
    section.scrollIntoView?.({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }
}
