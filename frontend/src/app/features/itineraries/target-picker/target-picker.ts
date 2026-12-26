import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { map, Observable, Subscription } from 'rxjs';

import { PageRequest, PageResponse } from '../../../core/api/page';
import { errorMessage } from '../../../core/http/api-error';
import { ListingService } from '../../catalog/data-access/listing.service';
import { DestinationService } from '../../destinations/data-access/destination.service';

export type PickerKind = 'destination' | 'accommodation' | 'restaurant' | 'activity' | 'event';

/** A destination or a listing chosen for a step. */
export interface PickedTarget {
  kind: PickerKind;
  id: number;
  name: string;
  place: string;
}

const KINDS: readonly { value: PickerKind; label: string }[] = [
  { value: 'destination', label: 'Destination' },
  { value: 'accommodation', label: 'Hébergement' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'activity', label: 'Activité' },
  { value: 'event', label: 'Événement' },
];
const RESULTS: PageRequest = { page: 0, size: 8, sort: 'name,asc' };

interface Named {
  id: number;
  name: string;
  city: string;
  region: string;
}

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  /** `destinationId`: city the results were searched in (null: the whole catalog). */
  | { status: 'done'; results: PickedTarget[]; total: number; destinationId: number | null };

/**
 * Search of the element of a new step among the real catalog: destinations (`/api/destinations/search`, always the
 * whole of Morocco) or listings of one type (`/api/accommodations`, `/restaurants`, `/activities`, `/events`,
 * filtered on the name and on `destinationId` when given).
 *
 * One search at a time: a new search, another type, another city or the end of the component cancel the request in
 * progress, so a late answer can never replace the current results. A new city also clears the results shown (they
 * belonged to the previous one), keeps the type and the name typed, and never searches by itself.
 */
@Component({
  selector: 'mt-target-picker',
  imports: [FormsModule],
  templateUrl: './target-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TargetPicker {
  readonly picked = output<PickedTarget>();
  /** Limits the listings to those of one destination (travel planner). */
  readonly destinationId = input<number | null>(null);

  private readonly destinations = inject(DestinationService);
  private readonly listings = inject(ListingService);

  protected readonly kinds = KINDS;
  protected readonly kind = signal<PickerKind>('destination');
  protected readonly term = signal('');
  protected readonly state = signal<SearchState>({ status: 'idle' });
  /** The city changed while results, an error or a search were shown: they were cleared. */
  protected readonly cityChanged = signal(false);

  /** Request of the search in progress, cancelled before any other search and when the component ends. */
  private request: Subscription | null = null;
  /** City seen at the previous check; undefined before the first one (nothing to clear then). */
  private seenDestinationId: number | null | undefined = undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancel());
    effect(() => {
      const destinationId = this.destinationId();
      untracked(() => this.onCityChange(destinationId));
    });
  }

  protected setKind(kind: PickerKind): void {
    this.cancel();
    this.kind.set(kind);
    this.cityChanged.set(false);
    this.state.set({ status: 'idle' });
  }

  protected search(): void {
    this.cancel();
    const kind = this.kind();
    const name = this.term().trim();
    const destinationId = this.destinationId();
    this.cityChanged.set(false);
    this.state.set({ status: 'loading' });
    this.request = this.query(kind, name, destinationId).subscribe({
      next: (page) => {
        this.request = null;
        this.state.set({
          status: 'done',
          total: page.totalElements,
          destinationId,
          results: page.content.map((item) => ({
            kind,
            id: item.id,
            name: item.name,
            place: [item.city, item.region].filter(Boolean).join(', '),
          })),
        });
      },
      error: (error: unknown) => {
        this.request = null;
        this.state.set({ status: 'error', message: errorMessage(error) });
      },
    });
  }

  /** Emits a result only if it is one of the results shown and they were searched in the current city. */
  protected choose(result: PickedTarget): void {
    const s = this.state();
    if (s.status !== 'done' || !s.results.includes(result) || s.destinationId !== this.destinationId()) {
      this.clearForNewCity();
      return;
    }
    this.picked.emit(result);
  }

  private onCityChange(destinationId: number | null): void {
    const previous = this.seenDestinationId;
    this.seenDestinationId = destinationId;
    if (previous === undefined || previous === destinationId) return;
    this.clearForNewCity();
  }

  /** Cancels the search in progress and clears what was shown, keeping the type and the name typed. */
  private clearForNewCity(): void {
    this.cancel();
    if (this.state().status === 'idle') return;
    this.state.set({ status: 'idle' });
    this.cityChanged.set(true);
  }

  private cancel(): void {
    this.request?.unsubscribe();
    this.request = null;
  }

  private query(kind: PickerKind, name: string, destinationId: number | null): Observable<PageResponse<Named>> {
    const byName = name ? { name } : {};
    const listingQuery = destinationId === null ? byName : { ...byName, destinationId };
    switch (kind) {
      case 'destination':
        return this.destinations.search(byName, RESULTS);
      case 'accommodation':
        return this.listings.accommodations(listingQuery, RESULTS).pipe(map(withPlace));
      case 'restaurant':
        return this.listings.restaurants(listingQuery, RESULTS).pipe(map(withPlace));
      case 'activity':
        return this.listings.activities(listingQuery, RESULTS).pipe(map(withPlace));
      case 'event':
        return this.listings.events(listingQuery, RESULTS).pipe(map(withPlace));
    }
  }
}

/** Listings carry their place in their destination summary. */
function withPlace(page: PageResponse<{ id: number; name: string; destination: { city: string; region: string } }>): PageResponse<Named> {
  return { ...page, content: page.content.map((l) => ({ id: l.id, name: l.name, city: l.destination.city, region: l.destination.region })) };
}
