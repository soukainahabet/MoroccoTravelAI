import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { combineLatest, distinctUntilChanged, Observable, of, startWith, Subject, switchMap } from 'rxjs';

import { Accommodation, ACCOMMODATION_TYPE_LABELS } from '../../../../core/api/listing';
import { Media } from '../../../../core/api/media';
import { LoadState, LOADING, toLoadState } from '../../../../core/http/load-state';
import { displayableImageUrl } from '../../../destinations/destination-card/destination-card';
import {
  formatLongDate,
  formatPrice,
  formatRating,
  mapLink,
  parseDestinationId,
} from '../../../destinations/destination-detail/detail-format';
import { destinationDetailLink } from '../../../destinations/destination-url';
import { PhotoCreditLine } from '../../../destinations/photo-credit/photo-credit';
import { PhotoDisplay } from '../../../destinations/photo-credit/photo-display';
import { CARD_IMAGE_WIDTH, DETAIL_IMAGE_WIDTH } from '../../../../shared/images/image-url';
import { RetryImage } from '../../../../shared/images/retry-image';
import { ZelligePlaceholder } from '../../../../shared/images/zellige-placeholder';
import { FavoriteToggle } from '../../../favorites/favorite-toggle/favorite-toggle';
import { ReservationForm } from '../../../reservations/reservation-form/reservation-form';
import { ReviewService } from '../../../reviews/data-access/review.service';
import { ReviewEditor } from '../../../reviews/review-editor/review-editor';
import { SentimentBadge } from '../../../../shared/components/sentiment-badge/sentiment-badge';
import { ListingService } from '../../data-access/listing.service';
import { formatTime, starsLabel } from '../accommodation-format';

export const REVIEWS_SHOWN = 3;

const NOT_FOUND: LoadState<never> = { status: 'error', message: 'Hébergement introuvable.', httpStatus: 404 };

/**
 * Accommodation page `/catalog/accommodations/:id`: the accommodation first, then — once it exists — its photos,
 * rating and latest reviews. Each secondary block loads and fails on its own, without hiding the rest of the page.
 */
@Component({
  selector: 'mt-accommodation-detail',
  imports: [RouterLink, PhotoCreditLine, RetryImage, ZelligePlaceholder, FavoriteToggle, ReservationForm, ReviewEditor, SentimentBadge],
  templateUrl: './accommodation-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class AccommodationDetail {
  /** Route parameter `:id` (bound by `withComponentInputBinding`). */
  readonly id = input.required<string>();

  private readonly listings = inject(ListingService);
  private readonly reviews = inject(ReviewService);
  private readonly title = inject(Title);
  private readonly retry$ = new Subject<void>();

  /** Same rule as destination ids: a positive integer, otherwise "not found" without calling the API. */
  protected readonly accommodationId = computed(() => parseDestinationId(this.id()));

  protected readonly accommodation: Signal<LoadState<Accommodation>> = toSignal(
    toObservable(this.accommodationId).pipe(
      switchMap((id) =>
        id === null
          ? of(NOT_FOUND)
          : this.retry$.pipe(
              startWith(undefined),
              switchMap(() => toLoadState(this.listings.accommodation(id))),
            ),
      ),
    ),
    { initialValue: LOADING },
  );

  /** Id of the loaded accommodation: secondary blocks only load for one that exists. */
  private readonly loadedId = computed(() => {
    const state = this.accommodation();
    return state.status === 'success' ? state.value.id : null;
  });

  /** Bumped when the user changes their review: the rating and the latest reviews are reloaded. */
  private readonly reviewsVersion = signal(0);

  protected readonly media = this.loadForAccommodation((id) => this.listings.media(id));
  protected readonly rating = this.loadForAccommodation((id) => this.reviews.listingSummary(id), this.reviewsVersion);
  protected readonly latestReviews = this.loadForAccommodation(
    (id) => this.reviews.listingReviews(id, { page: 0, size: REVIEWS_SHOWN, sort: 'createdAt,desc' }),
    this.reviewsVersion,
  );

  /** Hero photo (1280 px, new attempts before the zellige) and gallery photos (1280 px for the first, 500 px after). */
  protected readonly heroPhoto = new PhotoDisplay(DETAIL_IMAGE_WIDTH);
  protected readonly gallery = new PhotoDisplay(CARD_IMAGE_WIDTH);
  protected readonly cardWidth = CARD_IMAGE_WIDTH;
  protected readonly detailWidth = DETAIL_IMAGE_WIDTH;

  /** Stored URL of the hero photo, or null for the zellige (missing, invalid or given up). */
  protected readonly heroImage = computed(() => {
    const state = this.accommodation();
    return state.status === 'success' ? this.heroPhoto.url(state.value.imageUrl) : null;
  });

  /** Displayable photos of the gallery, in their display order; videos are listed as links. */
  protected readonly photos = computed(() => this.mediaOfType('IMAGE'));
  /** Credit of the hero photo when it is a reused one, once displayed. */
  protected readonly heroCredit = computed(() => this.heroPhoto.credit(this.heroImage()));
  protected readonly videos = computed(() => this.mediaOfType('VIDEO'));

  protected readonly typeLabels = ACCOMMODATION_TYPE_LABELS;
  protected readonly stars = [1, 2, 3, 4, 5] as const;
  protected readonly formatDate = formatLongDate;
  protected readonly formatPrice = formatPrice;
  protected readonly formatRating = formatRating;
  protected readonly formatTime = formatTime;
  protected readonly starsLabel = starsLabel;
  protected readonly mapLink = mapLink;
  protected readonly destinationLink = destinationDetailLink;

  constructor() {
    effect(() => {
      const state = this.accommodation();
      if (state.status === 'success') {
        this.title.setTitle(`${state.value.name} · MoroccoTravelAI`);
      } else if (state.status === 'error' && state.httpStatus === 404) {
        this.title.setTitle('Hébergement introuvable · MoroccoTravelAI');
      }
    });
  }

  protected retry(): void {
    this.retry$.next();
  }

  protected refreshReviews(): void {
    this.reviewsVersion.update((n) => n + 1);
  }

  /** Loads a block for the accommodation once it exists; back to loading when the accommodation changes. */
  private loadForAccommodation<T>(fetch: (id: number) => Observable<T>, version?: Signal<number>): Signal<LoadState<T>> {
    return toSignal(
      combineLatest([toObservable(this.loadedId).pipe(distinctUntilChanged()), version ? toObservable(version) : of(0)]).pipe(
        switchMap(([id]) => (id === null ? of(LOADING) : toLoadState(fetch(id)))),
      ),
      { initialValue: LOADING },
    );
  }

  private mediaOfType(type: Media['mediaType']): Media[] {
    const state = this.media();
    if (state.status !== 'success') {
      return [];
    }
    return state.value
      .filter((item) => item.mediaType === type && displayableImageUrl(item.url) !== null)
      .sort((a, b) => a.position - b.position);
  }
}
