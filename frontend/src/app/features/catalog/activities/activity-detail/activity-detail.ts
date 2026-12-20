import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Activity, ACTIVITY_CATEGORY_LABELS } from '../../../../core/api/listing';
import { formatDuration, mapLink } from '../../../destinations/destination-detail/detail-format';
import { destinationDetailLink } from '../../../destinations/destination-url';
import { FavoriteToggle } from '../../../favorites/favorite-toggle/favorite-toggle';
import { ReservationForm } from '../../../reservations/reservation-form/reservation-form';
import { ReviewEditor } from '../../../reviews/review-editor/review-editor';
import { ListingService } from '../../data-access/listing.service';
import { formatAmount } from '../../shared/catalog-format';
import { listingDetail } from '../../shared/listing-detail';
import { DetailStatus, ListingGallery, ListingHero, ListingReviews } from '../../shared/listing-detail-ui';

/** Activity page `/catalog/activities/:id`: facts, gallery and latest reviews. */
@Component({
  selector: 'mt-activity-detail',
  imports: [RouterLink, DetailStatus, ListingHero, ListingGallery, ListingReviews, FavoriteToggle, ReviewEditor, ReservationForm],
  templateUrl: './activity-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ActivityDetail {
  /** Route parameter `:id` (bound by `withComponentInputBinding`). */
  readonly id = input.required<string>();

  private readonly listings = inject(ListingService);
  protected readonly detail = listingDetail<Activity>(this.id, (id) => this.listings.activity(id), 'Activité introuvable');

  protected readonly categoryLabels = ACTIVITY_CATEGORY_LABELS;
  protected readonly formatAmount = formatAmount;
  protected readonly formatDuration = formatDuration;
  protected readonly mapLink = mapLink;
  protected readonly destinationLink = destinationDetailLink;
}
