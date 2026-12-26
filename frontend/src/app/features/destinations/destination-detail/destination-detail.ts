import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { combineLatest, distinctUntilChanged, map, Observable, of, startWith, Subject, switchMap } from 'rxjs';

import { Destination } from '../../../core/api/destination';
import { DESTINATION_CATEGORY_LABELS } from '../../../core/api/destination-category';
import {
  Accommodation,
  ACCOMMODATION_TYPE_LABELS,
  Activity,
  ACTIVITY_CATEGORY_LABELS,
  PRICE_RANGE_LABELS,
  Restaurant,
} from '../../../core/api/listing';
import { Media } from '../../../core/api/media';
import { PageResponse } from '../../../core/api/page';
import { LoadState, LOADING, toLoadState } from '../../../core/http/load-state';
import { accommodationDetailLink } from '../../catalog/accommodations/accommodation-url';
import { activityLink } from '../../catalog/activities/activity-config';
import { restaurantLink } from '../../catalog/restaurants/restaurant-config';
import { ListingService } from '../../catalog/data-access/listing.service';
import { FavoriteToggle } from '../../favorites/favorite-toggle/favorite-toggle';
import { ReviewService } from '../../reviews/data-access/review.service';
import { ReviewEditor } from '../../reviews/review-editor/review-editor';
import { SentimentBadge } from '../../../shared/components/sentiment-badge/sentiment-badge';
import { DestinationService } from '../data-access/destination.service';
import { displayableImageUrl } from '../destination-card/destination-card';
import { PhotoDisplay } from '../photo-credit/photo-display';
import { CARD_IMAGE_WIDTH, DETAIL_IMAGE_WIDTH } from '../../../shared/images/image-url';
import { RetryImage } from '../../../shared/images/retry-image';
import { ZelligePlaceholder } from '../../../shared/images/zellige-placeholder';
import { PhotoCreditLine } from '../photo-credit/photo-credit';
import {
  formatDuration,
  formatForecastDay,
  formatLongDate,
  formatPrice,
  formatRating,
  formatTemperature,
  mapLink,
  parseDestinationId,
  weatherInfo,
} from './detail-format';
import { ListingTeaser } from './listing-teaser';
import { WeatherIcon } from './weather-icon';

/** Listings shown per section; the full lists come with the catalog pages. */
export const LISTINGS_PER_SECTION = 3;
export const REVIEWS_SHOWN = 3;

const NOT_FOUND: LoadState<never> = { status: 'error', message: 'Destination introuvable.', httpStatus: 404 };

/**
 * Destination page `/destinations/:id`: the destination itself first, then — once it exists — its photos,
 * weather, rating, reviews and the activities, accommodations and restaurants located there.
 * Each secondary block loads and fails on its own, without hiding the rest of the page.
 */
@Component({
  selector: 'mt-destination-detail',
  imports: [
    RouterLink,
    DecimalPipe,
    ListingTeaser,
    WeatherIcon,
    FavoriteToggle,
    ReviewEditor,
    SentimentBadge,
    PhotoCreditLine,
    RetryImage,
    ZelligePlaceholder,
  ],
  templateUrl: './destination-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DestinationDetail {
  /** Route parameter `:id` (bound by `withComponentInputBinding`). */
  readonly id = input.required<string>();

  private readonly destinations = inject(DestinationService);
  private readonly listings = inject(ListingService);
  private readonly reviews = inject(ReviewService);
  private readonly title = inject(Title);
  private readonly retry$ = new Subject<void>();

  protected readonly destinationId = computed(() => parseDestinationId(this.id()));

  protected readonly destination: Signal<LoadState<Destination>> = toSignal(
    toObservable(this.destinationId).pipe(
      switchMap((id) =>
        id === null
          ? of(NOT_FOUND)
          : this.retry$.pipe(
              startWith(undefined),
              switchMap(() => toLoadState(this.destinations.getById(id))),
            ),
      ),
    ),
    { initialValue: LOADING },
  );

  /** Id of the loaded destination: secondary blocks only load for a destination that exists. */
  private readonly loadedId = computed(() => {
    const state = this.destination();
    return state.status === 'success' ? state.value.id : null;
  });

  /** Bumped when the user changes their review: the rating and the latest reviews are reloaded. */
  private readonly reviewsVersion = signal(0);

  protected readonly media = this.loadForDestination((id) => this.destinations.media(id));
  protected readonly weather = this.loadForDestination((id) => this.destinations.weather(id));
  protected readonly rating = this.loadForDestination((id) => this.reviews.destinationSummary(id), this.reviewsVersion);
  protected readonly latestReviews = this.loadForDestination(
    (id) => this.reviews.destinationReviews(id, { page: 0, size: REVIEWS_SHOWN, sort: 'createdAt,desc' }),
    this.reviewsVersion,
  );
  protected readonly activities = this.loadForDestination((id) =>
    this.listings.activities({ destinationId: id }, { page: 0, size: LISTINGS_PER_SECTION, sort: 'name,asc' }),
  );
  protected readonly accommodations = this.loadForDestination((id) =>
    this.listings.accommodations({ destinationId: id }, { page: 0, size: LISTINGS_PER_SECTION, sort: 'name,asc' }),
  );
  protected readonly restaurants = this.loadForDestination((id) =>
    this.listings.restaurants({ destinationId: id }, { page: 0, size: LISTINGS_PER_SECTION, sort: 'name,asc' }),
  );

  /** Hero photo (1280 px, new attempts before the zellige) and gallery photos (1280 px for the first, 500 px after). */
  protected readonly heroPhoto = new PhotoDisplay(DETAIL_IMAGE_WIDTH);
  protected readonly gallery = new PhotoDisplay(CARD_IMAGE_WIDTH);
  protected readonly cardWidth = CARD_IMAGE_WIDTH;
  protected readonly detailWidth = DETAIL_IMAGE_WIDTH;

  /** Stored URL of the hero photo, or null for the zellige (missing, invalid or given up). */
  protected readonly heroImage = computed(() => {
    const state = this.destination();
    return state.status === 'success' ? this.heroPhoto.url(state.value.imageUrl) : null;
  });
  /** Author, licence and source of the hero photo when it is a reused one, once displayed. */
  protected readonly heroCredit = computed(() => this.heroPhoto.credit(this.heroImage()));

  /** Displayable photos of the gallery, in their display order; videos are listed as links. */
  protected readonly photos = computed(() => this.mediaOfType('IMAGE'));
  protected readonly videos = computed(() => this.mediaOfType('VIDEO'));

  protected readonly categoryLabels = DESTINATION_CATEGORY_LABELS;
  protected readonly accommodationLabels = ACCOMMODATION_TYPE_LABELS;
  protected readonly activityLabels = ACTIVITY_CATEGORY_LABELS;
  protected readonly priceRangeLabels = PRICE_RANGE_LABELS;
  protected readonly stars = [1, 2, 3, 4, 5] as const;

  protected readonly weatherInfo = weatherInfo;
  protected readonly formatDay = formatForecastDay;
  protected readonly formatDate = formatLongDate;
  protected readonly formatTemperature = formatTemperature;
  protected readonly formatPrice = formatPrice;
  protected readonly formatDuration = formatDuration;
  protected readonly formatRating = formatRating;
  protected readonly mapLink = mapLink;
  protected readonly accommodationLink = accommodationDetailLink;
  protected readonly activityLink = activityLink;
  protected readonly restaurantLink = restaurantLink;

  constructor() {
    effect(() => {
      const state = this.destination();
      if (state.status === 'success') {
        this.title.setTitle(`${state.value.name} · MoroccoTravelAI`);
      } else if (state.status === 'error' && state.httpStatus === 404) {
        this.title.setTitle('Destination introuvable · MoroccoTravelAI');
      }
    });
  }

  protected retry(): void {
    this.retry$.next();
  }

  protected refreshReviews(): void {
    this.reviewsVersion.update((n) => n + 1);
  }

  protected accommodationMeta(item: Accommodation): (string | null)[] {
    const price = formatPrice(item.pricePerNight);
    return [item.starRating ? `${item.starRating} ★` : null, price ? `dès ${price} / nuit` : null];
  }

  protected restaurantMeta(item: Restaurant): (string | null)[] {
    const price = formatPrice(item.averagePrice);
    return [
      item.cuisine,
      item.priceRange ? this.priceRangeLabels[item.priceRange] : null,
      price ? `≈ ${price}` : null,
    ];
  }

  protected activityMeta(item: Activity): (string | null)[] {
    const price = formatPrice(item.price);
    return [formatDuration(item.durationMinutes), price ? `dès ${price}` : null];
  }

  protected hasItems<T>(state: LoadState<PageResponse<T>>): boolean {
    return state.status === 'success' && state.value.content.length > 0;
  }

  private mediaOfType(type: Media['mediaType']): Media[] {
    const state = this.media();
    if (state.status !== 'success') return [];
    return [...state.value]
      .filter((item) => item.mediaType === type && displayableImageUrl(item.url) !== null)
      .sort((a, b) => a.position - b.position);
  }

  /** Runs `fetch` for the loaded destination; stays `loading` while there is none. */
  private loadForDestination<T>(fetch: (id: number) => Observable<T>, version?: Signal<number>): Signal<LoadState<T>> {
    return toSignal(
      combineLatest([toObservable(this.loadedId).pipe(distinctUntilChanged()), version ? toObservable(version) : of(0)]).pipe(
        switchMap(([id]) => (id === null ? of(LOADING) : toLoadState(fetch(id)))),
        map((state) => state as LoadState<T>),
      ),
      { initialValue: LOADING },
    );
  }
}

