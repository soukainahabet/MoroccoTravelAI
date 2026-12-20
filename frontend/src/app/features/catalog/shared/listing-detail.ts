import { computed, effect, inject, signal, Signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { combineLatest, distinctUntilChanged, Observable, of, startWith, Subject, switchMap } from 'rxjs';

import { Media } from '../../../core/api/media';
import { PageResponse } from '../../../core/api/page';
import { RatingSummary, Review } from '../../../core/api/review';
import { LoadState, LOADING, toLoadState } from '../../../core/http/load-state';
import { displayableImageUrl } from '../../destinations/destination-card/destination-card';
import { parseDestinationId } from '../../destinations/destination-detail/detail-format';
import { ReviewService } from '../../reviews/data-access/review.service';
import { ListingService } from '../data-access/listing.service';

export const REVIEWS_SHOWN = 3;

export interface ListingDetail<T> {
  readonly item: Signal<LoadState<T>>;
  readonly heroImage: Signal<string | null>;
  readonly photos: Signal<Media[]>;
  readonly videos: Signal<Media[]>;
  readonly rating: Signal<LoadState<RatingSummary>>;
  readonly reviews: Signal<LoadState<PageResponse<Review>>>;
  retry(): void;
  /** Reloads the rating and the latest reviews (after the user wrote, edited or deleted their review). */
  refreshReviews(): void;
}

/**
 * State of a catalog listing page (call from a field initializer): the listing first, then — once it exists —
 * its media, rating and latest reviews, each loading and failing on its own. An invalid id is "not found"
 * without calling the API. The page title follows the listing (`notFoundTitle` on 404).
 */
export function listingDetail<T extends { id: number; name: string; imageUrl: string | null }>(
  rawId: Signal<string>,
  fetch: (id: number) => Observable<T>,
  notFoundTitle: string,
): ListingDetail<T> {
  const listings = inject(ListingService);
  const reviews = inject(ReviewService);
  const title = inject(Title);
  const retry$ = new Subject<void>();
  const notFound: LoadState<never> = { status: 'error', message: notFoundTitle, httpStatus: 404 };

  const id = computed(() => parseDestinationId(rawId()));
  const item = toSignal(
    toObservable(id).pipe(
      switchMap((value) =>
        value === null
          ? of(notFound)
          : retry$.pipe(
              startWith(undefined),
              switchMap(() => toLoadState(fetch(value))),
            ),
      ),
    ),
    { initialValue: LOADING as LoadState<T> },
  );

  const loadedId = computed(() => {
    const state = item();
    return state.status === 'success' ? state.value.id : null;
  });
  const reviewsVersion = signal(0);
  const forLoaded = <R>(load: (listingId: number) => Observable<R>, version?: Signal<number>): Signal<LoadState<R>> =>
    toSignal(
      combineLatest([toObservable(loadedId).pipe(distinctUntilChanged()), version ? toObservable(version) : of(0)]).pipe(
        switchMap(([listingId]) => (listingId === null ? of(LOADING) : toLoadState(load(listingId)))),
      ),
      { initialValue: LOADING as LoadState<R> },
    );

  const media = forLoaded((listingId) => listings.media(listingId));
  const mediaOfType = (type: Media['mediaType']) => {
    const state = media();
    return state.status === 'success'
      ? state.value
          .filter((entry) => entry.mediaType === type && displayableImageUrl(entry.url) !== null)
          .sort((a, b) => a.position - b.position)
      : [];
  };

  effect(() => {
    const state = item();
    if (state.status === 'success') {
      title.setTitle(`${state.value.name} · MoroccoTravelAI`);
    } else if (state.status === 'error' && state.httpStatus === 404) {
      title.setTitle(`${notFoundTitle} · MoroccoTravelAI`);
    }
  });

  return {
    item,
    heroImage: computed(() => {
      const state = item();
      return state.status === 'success' ? displayableImageUrl(state.value.imageUrl) : null;
    }),
    photos: computed(() => mediaOfType('IMAGE')),
    videos: computed(() => mediaOfType('VIDEO')),
    rating: forLoaded((listingId) => reviews.listingSummary(listingId), reviewsVersion),
    reviews: forLoaded(
      (listingId) => reviews.listingReviews(listingId, { page: 0, size: REVIEWS_SHOWN, sort: 'createdAt,desc' }),
      reviewsVersion,
    ),
    retry: () => retry$.next(),
    refreshReviews: () => reviewsVersion.update((n) => n + 1),
  };
}
