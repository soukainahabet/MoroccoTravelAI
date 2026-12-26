import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { DestinationSummary } from '../../../core/api/listing';
import { destinationDetailLink } from '../../destinations/destination-url';
import { PhotoCreditLine } from '../../destinations/photo-credit/photo-credit';
import { PhotoDisplay } from '../../destinations/photo-credit/photo-display';
import { CARD_IMAGE_WIDTH } from '../../../shared/images/image-url';
import { RetryImage } from '../../../shared/images/retry-image';
import { ZelligePlaceholder } from '../../../shared/images/zellige-placeholder';

/** Fields shared by every catalog listing, as needed by the card. */
export interface CardListing {
  readonly id: number;
  readonly name: string;
  readonly description: string;
  readonly imageUrl: string | null;
  readonly destination: DestinationSummary;
}

/**
 * Card of a catalog listing (restaurant, activity, event): image (lazy, 500 px, new attempts then fallback), type badge, optional
 * status badge, name linking to the detail page, destination link, short facts and a highlighted price.
 * A known free-licence photo carries its credit (author, licence, source) above the stretched link.
 */
@Component({
  selector: 'mt-catalog-card',
  imports: [RouterLink, PhotoCreditLine, RetryImage, ZelligePlaceholder],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    @let l = listing();
    <article class="group relative flex h-full flex-col overflow-hidden rounded-card bg-white shadow-card transition-shadow hover:shadow-elevated">
      <div class="relative aspect-[3/2] overflow-hidden bg-cedar-800">
        @if (imageUrl(); as url) {
          <img
            [mtRetryImage]="photo.src(url)"
            [mtRetryImageFallback]="url"
            [alt]="photo.alt(url)"
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            width="600"
            height="400"
            class="size-full object-cover text-transparent transition-transform duration-500 group-hover:scale-105"
            (imageLoaded)="photo.loaded(url)"
            (imageFailed)="photo.failed(url)"
          />
        } @else {
          <mt-zellige-placeholder ornament class="size-full" />
        }
        <span class="absolute top-4 left-4 rounded-full bg-sand-50/95 px-3 py-1 text-xs font-semibold text-cedar-800 shadow-soft">
          {{ badge() }}
        </span>
        @if (status(); as s) {
          <span class="absolute top-4 right-4 rounded-full px-3 py-1 text-xs font-semibold shadow-soft" [class]="statusClass()">
            {{ s }}
          </span>
        }
        @if (credit(); as c) {
          <mt-photo-credit
            class="absolute right-2 bottom-2 z-10 block max-w-[calc(100%-1rem)] rounded bg-cedar-950/70 px-2 py-0.5 text-xs text-sand-50 [--focus-ring:var(--color-sand-100)]"
            [credit]="c"
          />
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

  protected readonly photo = new PhotoDisplay(CARD_IMAGE_WIDTH);
  /** Stored URL of the photo, or null for the fallback (missing, invalid or given up after the new attempts). */
  protected readonly imageUrl = computed(() => this.photo.url(this.listing().imageUrl));
  /** Credit of the photo once displayed; none for an unknown URL, while loading or after giving up. */
  protected readonly credit = computed(() => this.photo.credit(this.imageUrl()));
  protected readonly destinationLink = computed(() => destinationDetailLink(this.listing().destination.id));
  protected readonly statusClass = computed(() =>
    this.statusTone() === 'positive' ? 'bg-cedar-700 text-white' : 'bg-ink/75 text-white',
  );
}
