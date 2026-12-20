import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Accommodation, ACCOMMODATION_TYPE_LABELS } from '../../../../core/api/listing';
import { displayableImageUrl } from '../../../destinations/destination-card/destination-card';
import { formatPrice } from '../../../destinations/destination-detail/detail-format';
import { destinationDetailLink } from '../../../destinations/destination-url';
import { starsLabel } from '../accommodation-format';
import { accommodationDetailLink } from '../accommodation-url';

/**
 * Accommodation card: image (lazy, with fallback), type, name linking to the detail page,
 * destination (link to its page), stars, price per night and description.
 */
@Component({
  selector: 'mt-accommodation-card',
  imports: [RouterLink],
  templateUrl: './accommodation-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
})
export class AccommodationCard {
  readonly accommodation = input.required<Accommodation>();

  /** URL that failed to load: the fallback replaces it (reset automatically if the URL changes). */
  private readonly failedUrl = signal<string | null>(null);

  protected readonly imageUrl = computed(() => {
    const url = displayableImageUrl(this.accommodation().imageUrl);
    return url !== null && url !== this.failedUrl() ? url : null;
  });
  protected readonly typeLabel = computed(() => ACCOMMODATION_TYPE_LABELS[this.accommodation().accommodationType]);
  protected readonly detailLink = computed(() => accommodationDetailLink(this.accommodation().id));
  protected readonly destinationLink = computed(() => destinationDetailLink(this.accommodation().destination.id));
  protected readonly stars = computed(() => this.accommodation().starRating ?? 0);
  protected readonly starsLabel = computed(() => starsLabel(this.accommodation().starRating));
  protected readonly price = computed(() => formatPrice(this.accommodation().pricePerNight));
  protected readonly starSlots = [1, 2, 3, 4, 5] as const;

  protected onImageError(url: string): void {
    this.failedUrl.set(url);
  }
}
