import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { PRICE_RANGE_LABELS, Restaurant } from '../../../../core/api/listing';
import { mapLink } from '../../../destinations/destination-detail/detail-format';
import { destinationDetailLink } from '../../../destinations/destination-url';
import { FavoriteToggle } from '../../../favorites/favorite-toggle/favorite-toggle';
import { ReviewEditor } from '../../../reviews/review-editor/review-editor';
import { ListingService } from '../../data-access/listing.service';
import { formatAmount, weekSchedule } from '../../shared/catalog-format';
import { listingDetail } from '../../shared/listing-detail';
import { DetailStatus, ListingGallery, ListingHero, ListingReviews } from '../../shared/listing-detail-ui';

/** Restaurant page `/catalog/restaurants/:id`: facts, opening hours, gallery and latest reviews. */
@Component({
  selector: 'mt-restaurant-detail',
  imports: [RouterLink, DetailStatus, ListingHero, ListingGallery, ListingReviews, FavoriteToggle, ReviewEditor],
  templateUrl: './restaurant-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class RestaurantDetail {
  /** Route parameter `:id` (bound by `withComponentInputBinding`). */
  readonly id = input.required<string>();

  private readonly listings = inject(ListingService);
  protected readonly detail = listingDetail<Restaurant>(this.id, (id) => this.listings.restaurant(id), 'Restaurant introuvable');

  /** Weekly opening hours; null when the restaurant has none. */
  protected readonly schedule = computed(() => {
    const state = this.detail.item();
    return state.status === 'success' && state.value.openingHours.length > 0 ? weekSchedule(state.value.openingHours) : null;
  });

  protected readonly priceRangeLabels = PRICE_RANGE_LABELS;
  protected readonly formatAmount = formatAmount;
  protected readonly mapLink = mapLink;
  protected readonly destinationLink = destinationDetailLink;
}
