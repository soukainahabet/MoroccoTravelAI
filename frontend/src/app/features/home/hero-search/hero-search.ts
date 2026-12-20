import { ChangeDetectionStrategy, Component, model, output } from '@angular/core';

import { isTravelTheme } from '../home-search';
import { TRAVEL_THEMES, TravelTheme } from '../home.data';

/**
 * Homepage search: filters the destinations shown on the page as the user types (static data, no API call).
 * `query` and `theme` are two-way bound by the homepage; submitting asks it to bring the results into view.
 */
@Component({
  selector: 'mt-hero-search',
  templateUrl: './hero-search.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroSearch {
  readonly query = model('');
  readonly theme = model<TravelTheme | null>(null);
  /** Emitted on submit (Enter or button). */
  readonly submitted = output<void>();

  protected readonly themes = TRAVEL_THEMES;

  protected onQueryInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected onThemeChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.theme.set(isTravelTheme(value) ? value : null);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    this.submitted.emit();
  }
}
