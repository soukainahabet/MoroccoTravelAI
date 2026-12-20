import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { map, Observable } from 'rxjs';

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

/**
 * Search of the element of a new step among the real catalog: destinations (`/api/destinations/search`) or listings
 * of one type (`/api/accommodations`, `/restaurants`, `/activities`, `/events`, filtered on the name).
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
  protected readonly state = signal<
    { status: 'idle' } | { status: 'loading' } | { status: 'error'; message: string } | { status: 'done'; results: PickedTarget[]; total: number }
  >({ status: 'idle' });

  protected setKind(kind: PickerKind): void {
    this.kind.set(kind);
    this.state.set({ status: 'idle' });
  }

  protected search(): void {
    const kind = this.kind();
    const name = this.term().trim();
    this.state.set({ status: 'loading' });
    this.query(kind, name).subscribe({
      next: (page) =>
        this.state.set({
          status: 'done',
          total: page.totalElements,
          results: page.content.map((item) => ({
            kind,
            id: item.id,
            name: item.name,
            place: [item.city, item.region].filter(Boolean).join(', '),
          })),
        }),
      error: (error: unknown) => this.state.set({ status: 'error', message: errorMessage(error) }),
    });
  }

  private query(kind: PickerKind, name: string): Observable<PageResponse<Named>> {
    const byName = name ? { name } : {};
    const destinationId = this.destinationId();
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
