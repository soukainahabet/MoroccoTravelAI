import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Destination } from '../../../core/api/destination';
import { DESTINATION_CATEGORY_LABELS } from '../../../core/api/destination-category';
import { destinationDetailLink } from '../destination-url';
import { PhotoCreditLine } from '../photo-credit/photo-credit';
import { PhotoDisplay } from '../photo-credit/photo-display';
import { RetryImage } from '../../../shared/images/retry-image';
import { CARD_IMAGE_WIDTH } from '../../../shared/images/image-url';
import { ZelligePlaceholder } from '../../../shared/images/zellige-placeholder';

// Kept here for the views that already import it from the destination card.
export { displayableImageUrl } from '../../../shared/images/image-url';

/**
 * Destination card: image (lazy, 500 px, new attempts then fallback) and the credit of a known reused photo once displayed, category, name linking to the detail page,
 * city and region as filter buttons (exact values from the data, as the API expects), description.
 */
@Component({
  selector: 'mt-destination-card',
  imports: [RouterLink, PhotoCreditLine, RetryImage, ZelligePlaceholder],
  templateUrl: './destination-card.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
})
export class DestinationCard {
  readonly destination = input.required<Destination>();
  readonly cityFilter = output<string>();
  readonly regionFilter = output<string>();

  protected readonly photo = new PhotoDisplay(CARD_IMAGE_WIDTH);
  /** Stored URL of the photo, or null for the fallback (missing, invalid or given up after the new attempts). */
  protected readonly imageUrl = computed(() => this.photo.url(this.destination().imageUrl));
  /** Author, licence and source of the photo when it is a reused one, once it is displayed. */
  protected readonly credit = computed(() => this.photo.credit(this.imageUrl()));
  protected readonly categoryLabel = computed(() => DESTINATION_CATEGORY_LABELS[this.destination().category]);
  protected readonly detailLink = computed(() => destinationDetailLink(this.destination().id));
}
