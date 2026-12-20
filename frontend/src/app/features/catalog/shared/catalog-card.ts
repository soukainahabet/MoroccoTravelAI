import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { DestinationSummary } from '../../../core/api/listing';
import { displayableImageUrl } from '../../destinations/destination-card/destination-card';
import { destinationDetailLink } from '../../destinations/destination-url';

/** Fields shared by every catalog listing, as needed by the card. */
export interface CardListing {
  readonly id: number;
  readonly name: string;
  readonly description: string;
  readonly imageUrl: string | null;
  readonly destination: DestinationSummary;
}

/**
 * Card of a catalog listing (restaurant, activity, event): image (lazy, with fallback), type badge, optional
 * status badge, name linking to the detail page, destination link, short facts and a highlighted price.
 */
@Component({
  selector: 'mt-catalog-card',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    @let l = listing();
    <article class="group relative flex h-full flex-col overflow-hidden rounded-card bg-white shadow-card transition-shadow hover:shadow-elevated">
      <div class="relative aspect-[3/2] overflow-hidden bg-cedar-800">
        @if (imageUrl(); as url) {
          <img
            [src]="url"
            alt=""
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            width="600"
            height="400"
            class="size-full object-cover text-transparent transition-transform duration-500 group-hover:scale-105"
            (error)="failedUrl.set(url)"
          />
        } @else {
          <div aria-hidden="true" class="image-fallback bg-zellige flex size-full items-center justify-center">
            <svg viewBox="0 0 32 32" class="size-14 opacity-80">
              <rect x="7" y="7" width="18" height="18" rx="1.5" class="fill-terracotta-500" />
              <rect x="7" y="7" width="18" height="18" rx="1.5" transform="rotate(45 16 16)" class="fill-terracotta-500" />
              <circle cx="16" cy="16" r="5" class="fill-cedar-800" />
            </svg>
          </div>
        }
        <span class="absolute top-4 left-4 rounded-full bg-sand-50/95 px-3 py-1 text-xs font-semibold text-cedar-800 shadow-soft">
          {{ badge() }}
        </span>
        @if (status(); as s) {
          <span class="absolute top-4 right-4 rounded-full px-3 py-1 text-xs font-semibold shadow-soft" [class]="statusClass()">
            {{ s }}
          </span>
        }
      </div>

      <div class="flex flex-1 flex-col p-5">
        <h3 class="text-xl font-semibold">
          <a [routerLink]="link()" class="rounded after:absolute after:inset-0 after:content-[''] group-hover:text-terracotta-700">
            {{ l.name }}
          </a>
        </h3>
        <!-- Above the stretched link so that the destination link stays clickable -->
        <p class="relative z-10 mt-1 text-sm text-ink-muted">
          <a [routerLink]="destinationLink()" class="min-h-6 rounded font-medium hover:text-terracotta-700 hover:underline">
            {{ l.destination.name }}
          </a>
          @if (l.destination.city !== l.destination.name) {
            <span aria-hidden="true"> · </span>{{ l.destination.city }}
          }
        </p>
        @if (facts().length > 0) {
          <ul class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm font-medium text-cedar-800">
            @for (fact of facts(); track fact) {
              <li>{{ fact }}</li>
            }
          </ul>
        }
        <p class="mt-3 line-clamp-3 flex-1 text-sm leading-relaxed text-ink-muted">{{ l.description }}</p>
        @if (price(); as p) {
          <p class="mt-4 border-t border-sand-200 pt-3 text-sm text-ink-muted">
            {{ pricePrefix() }} <span class="text-base font-semibold text-cedar-800">{{ p }}</span>
          </p>
        }
      </div>
    </article>
  `,
})
export class CatalogCard {
  readonly listing = input.required<CardListing>();
  readonly link = input.required<readonly (string | number)[]>();
  readonly badge = input.required<string>();
  /** Short facts, already formatted; empty values are left out. */
  readonly facts = input<readonly string[], readonly (string | null)[]>([], {
    transform: (items) => items.filter((item): item is string => !!item),
  });
  readonly price = input<string | null>(null);
  readonly pricePrefix = input('dès');
  /** Optional status badge ("À venir", "Terminé"…) and its tone. */
  readonly status = input<string | null>(null);
  readonly statusTone = input<'positive' | 'neutral'>('neutral');

  protected readonly failedUrl = signal<string | null>(null);
  protected readonly imageUrl = computed(() => {
    const url = displayableImageUrl(this.listing().imageUrl);
    return url !== null && url !== this.failedUrl() ? url : null;
  });
  protected readonly destinationLink = computed(() => destinationDetailLink(this.listing().destination.id));
  protected readonly statusClass = computed(() =>
    this.statusTone() === 'positive' ? 'bg-cedar-700 text-white' : 'bg-ink/75 text-white',
  );
}
