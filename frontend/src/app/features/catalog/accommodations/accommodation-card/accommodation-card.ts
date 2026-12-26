import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Accommodation, ACCOMMODATION_TYPE_LABELS } from '../../../../core/api/listing';
import { formatPrice } from '../../../destinations/destination-detail/detail-format';
import { destinationDetailLink } from '../../../destinations/destination-url';
import { PhotoCreditLine } from '../../../destinations/photo-credit/photo-credit';
import { PhotoDisplay } from '../../../destinations/photo-credit/photo-display';
import { CARD_IMAGE_WIDTH } from '../../../../shared/images/image-url';
import { RetryImage } from '../../../../shared/images/retry-image';
import { ZelligePlaceholder } from '../../../../shared/images/zellige-placeholder';
import { starsLabel } from '../accommodation-format';
import { accommodationDetailLink } from '../accommodation-url';

/**
 * Accommodation card: image (lazy, with fallback), type, name linking to the detail page,
 * destination (link to its page), stars, price per night and description.
 */
@Component({
  selector: 'mt-accommodation-card',
  imports: [RouterLink, PhotoCreditLine, RetryImage, ZelligePlaceholder],
  templateUrl: './accommodation-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
})
export class AccommodationCard {
  readonly accommodation = input.required<Accommodation>();

  protected readonly photo = new PhotoDisplay(CARD_IMAGE_WIDTH);
  /** Stored URL of the photo, or null for the fallback (missing, invalid or given up after the new attempts). */
  protected readonly imageUrl = computed(() => this.photo.url(this.accommodation().imageUrl));
  /** Credit of the photo once displayed; none for an unknown URL, while loading or after giving up. */
  protected readonly credit = computed(() => this.photo.credit(this.imageUrl()));
  protected readonly typeLabel = computed(() => ACCOMMODATION_TYPE_LABELS[this.accommodation().accommodationType]);
  protected readonly detailLink = computed(() => accommodationDetailLink(this.accommodation().id));
  protected readonly destinationLink = computed(() => destinationDetailLink(this.accommodation().destination.id));
  protected readonly stars = computed(() => this.accommodation().starRating ?? 0);
  protected readonly starsLabel = computed(() => starsLabel(this.accommodation().starRating));
  protected readonly price = computed(() => formatPrice(this.accommodation().pricePerNight));
  protected readonly starSlots = [1, 2, 3, 4, 5] as const;
}
