import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CARD_IMAGE_WIDTH } from '../../../shared/images/image-url';
import { RetryImage } from '../../../shared/images/retry-image';
import { ZelligePlaceholder } from '../../../shared/images/zellige-placeholder';
import { PhotoCreditLine } from '../photo-credit/photo-credit';
import { PhotoDisplay } from '../photo-credit/photo-display';

/**
 * Compact card of a catalog listing (accommodation, restaurant or activity) on the destination page.
 * With `link`, the whole card leads to the listing's page (stretched link on the name). The photo (500 px) gets new
 * attempts before the zellige replaces it; once displayed, a known free-licence photo carries its credit, above the
 * stretched link.
 */
@Component({
  selector: 'mt-listing-teaser',
  imports: [RouterLink, PhotoCreditLine, RetryImage, ZelligePlaceholder],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    <article
      class="card-lift flex h-full flex-col overflow-hidden rounded-card bg-white shadow-card hover:shadow-elevated"
      [class.relative]="link()"
      [class.group]="link()"
    >
      <div class="relative aspect-[16/10] overflow-hidden bg-cedar-800">
        @if (image(); as url) {
          <img
            [mtRetryImage]="photo.src(url)"
            [mtRetryImageFallback]="url"
            [alt]="photo.alt(url)"
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            width="480"
            height="300"
            class="size-full object-cover text-transparent"
            (imageLoaded)="photo.loaded(url)"
            (imageFailed)="photo.failed(url)"
          />
        } @else {
          <mt-zellige-placeholder class="block size-full" />
        }
        <span class="absolute top-3 left-3 rounded-full bg-sand-50/95 px-3 py-1 text-xs font-semibold text-cedar-800 shadow-soft">
          {{ kind() }}
        </span>
        @if (credit(); as c) {
          <mt-photo-credit
            class="absolute right-2 bottom-2 z-10 block max-w-[calc(100%-1rem)] rounded bg-cedar-950/70 px-2 py-0.5 text-xs text-sand-50 [--focus-ring:var(--color-sand-100)]"
            [credit]="c"
          />
        }
      </div>
      <div class="flex flex-1 flex-col p-5">
        <h4 class="text-lg font-semibold">
          @if (link(); as target) {
            <a [routerLink]="target" class="rounded after:absolute after:inset-0 after:content-[''] group-hover:text-terracotta-700">{{ name() }}</a>
          } @else {
            {{ name() }}
          }
        </h4>
        @if (description()) {
          <p class="mt-1.5 line-clamp-2 flex-1 text-sm leading-relaxed text-ink-muted">{{ description() }}</p>
        }
        @if (meta().length > 0) {
          <ul class="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium text-cedar-800">
            @for (item of meta(); track item) {
              <li>{{ item }}</li>
            }
          </ul>
        }
      </div>
    </article>
  `,
})
export class ListingTeaser {
  readonly name = input.required<string>();
  readonly kind = input.required<string>();
  readonly description = input<string | null>(null);
  readonly imageUrl = input<string | null>(null);
  /** Router link of the listing's detail page, when it exists. */
  readonly link = input<readonly (string | number)[] | null>(null);
  /** Short facts (price, duration, stars…), already formatted; empty values are left out. */
  readonly meta = input<readonly string[], readonly (string | null)[]>([], {
    transform: (items) => items.filter((item): item is string => !!item),
  });

  protected readonly photo = new PhotoDisplay(CARD_IMAGE_WIDTH);
  /** Stored URL of the photo, or null for the zellige (missing, invalid or given up after the new attempts). */
  protected readonly image = computed(() => this.photo.url(this.imageUrl()));
  /** Credit of the photo once displayed; none for an unknown URL, while loading or after giving up. */
  protected readonly credit = computed(() => this.photo.credit(this.image()));
}
