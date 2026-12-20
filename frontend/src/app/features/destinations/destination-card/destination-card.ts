import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Destination } from '../../../core/api/destination';
import { DESTINATION_CATEGORY_LABELS } from '../../../core/api/destination-category';
import { destinationDetailLink } from '../destination-url';

/** Only absolute http(s) URLs are displayed; anything else gets the fallback visual. */
export function displayableImageUrl(url: string | null): string | null {
  if (!url?.trim()) {
    return null;
  }
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * Destination card: image (lazy, with fallback), category, name linking to the detail page,
 * city and region as filter buttons (exact values from the data, as the API expects), description.
 */
@Component({
  selector: 'mt-destination-card',
  imports: [RouterLink],
  templateUrl: './destination-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
})
export class DestinationCard {
  readonly destination = input.required<Destination>();
  readonly cityFilter = output<string>();
  readonly regionFilter = output<string>();

  /** URL that failed to load: the fallback replaces it (reset automatically if the URL changes). */
  private readonly failedUrl = signal<string | null>(null);

  protected readonly imageUrl = computed(() => {
    const url = displayableImageUrl(this.destination().imageUrl);
    return url !== null && url !== this.failedUrl() ? url : null;
  });
  protected readonly categoryLabel = computed(() => DESTINATION_CATEGORY_LABELS[this.destination().category]);
  protected readonly detailLink = computed(() => destinationDetailLink(this.destination().id));

  protected onImageError(url: string): void {
    this.failedUrl.set(url);
  }
}
