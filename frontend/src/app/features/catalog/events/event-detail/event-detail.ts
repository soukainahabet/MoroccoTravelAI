import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { EVENT_CATEGORY_LABELS, TravelEvent } from '../../../../core/api/listing';
import { mapLink } from '../../../destinations/destination-detail/detail-format';
import { destinationDetailLink } from '../../../destinations/destination-url';
import { FavoriteToggle } from '../../../favorites/favorite-toggle/favorite-toggle';
import { ReviewEditor } from '../../../reviews/review-editor/review-editor';
import { ListingService } from '../../data-access/listing.service';
import { formatPeriod, formatTime } from '../../shared/catalog-format';
import { listingDetail } from '../../shared/listing-detail';
import { DetailStatus, ListingGallery, ListingHero, ListingReviews } from '../../shared/listing-detail-ui';
import { eventPrice, eventStatus } from '../event-config';

/** Event page `/catalog/events/:id`: dates, status (upcoming, in progress, past), facts, gallery and reviews. */
@Component({
  selector: 'mt-event-detail',
  imports: [RouterLink, DetailStatus, ListingHero, ListingGallery, ListingReviews, FavoriteToggle, ReviewEditor],
  templateUrl: './event-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class EventDetail {
  /** Route parameter `:id` (bound by `withComponentInputBinding`). */
  readonly id = input.required<string>();

  private readonly listings = inject(ListingService);
  protected readonly detail = listingDetail<TravelEvent>(this.id, (id) => this.listings.event(id), 'Événement introuvable');

  protected readonly categoryLabels = EVENT_CATEGORY_LABELS;
  protected readonly formatPeriod = formatPeriod;
  protected readonly formatTime = formatTime;
  protected readonly price = eventPrice;
  protected readonly status = eventStatus;
  protected readonly mapLink = mapLink;
  protected readonly destinationLink = destinationDetailLink;
}
