import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { displayableImageUrl } from '../destination-card/destination-card';

/**
 * Compact card of a catalog listing (accommodation, restaurant or activity) on the destination page.
 * With `link`, the whole card leads to the listing's page (stretched link on the name).
 */
@Component({
  selector: 'mt-listing-teaser',
  imports: [RouterLink],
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
            [src]="url"
            alt=""
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            width="480"
            height="300"
            class="size-full object-cover text-transparent"
            (error)="failedUrl.set(url)"
          />
        } @else {
          <div aria-hidden="true" class="bg-zellige size-full"></div>
        }
        <span class="absolute top-3 left-3 rounded-full bg-sand-50/95 px-3 py-1 text-xs font-semibold text-cedar-800 shadow-soft">
          {{ kind() }}
        </span>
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

  protected readonly failedUrl = signal<string | null>(null);
  protected readonly image = computed(() => {
    const url = displayableImageUrl(this.imageUrl());
    return url !== null && url !== this.failedUrl() ? url : null;
  });
}
