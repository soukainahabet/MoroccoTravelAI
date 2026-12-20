import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { DestinationSummary } from '../../../core/api/listing';
import { Media } from '../../../core/api/media';
import { PageResponse } from '../../../core/api/page';
import { RatingSummary, Review } from '../../../core/api/review';
import { LoadState } from '../../../core/http/load-state';
import { formatLongDate, formatRating } from '../../destinations/destination-detail/detail-format';
import { destinationDetailLink } from '../../destinations/destination-url';

const STAR_PATH = 'M10 1.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L10 14.9l-5.3 2.7 1-5.8L1.5 7.7l5.9-.9z';

/** Loading skeleton, "not found" (404) and error-with-retry states of a listing page. */
@Component({
  selector: 'mt-detail-status',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = state();
    @if (s.status === 'loading') {
      <div aria-busy="true" aria-live="polite">
        <p class="sr-only">Chargement…</p>
        <div aria-hidden="true" class="h-[22rem] animate-pulse bg-cedar-900 sm:h-[28rem]"></div>
        <div aria-hidden="true" class="container-page grid gap-10 py-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div class="space-y-4">
            <div class="h-8 w-1/3 animate-pulse rounded bg-sand-200"></div>
            <div class="h-4 w-full animate-pulse rounded bg-sand-100"></div>
            <div class="h-4 w-5/6 animate-pulse rounded bg-sand-100"></div>
          </div>
          <div class="h-64 animate-pulse rounded-card bg-sand-100"></div>
        </div>
      </div>
    } @else if (s.status === 'error') {
      <section aria-labelledby="detail-error-title" class="container-page py-20 text-center lg:py-28">
        @if (s.httpStatus === 404) {
          <p class="text-xs font-semibold tracking-[0.2em] text-terracotta-700 uppercase">Erreur 404</p>
          <h1 id="detail-error-title" class="mt-3 text-4xl font-semibold sm:text-5xl">{{ notFoundTitle() }}</h1>
          <p class="mx-auto mt-4 max-w-xl text-lg text-ink-muted">{{ notFoundText() }}</p>
        } @else {
          <h1 id="detail-error-title" class="text-4xl font-semibold sm:text-5xl">{{ unavailableTitle() }}</h1>
          <p role="alert" class="mx-auto mt-4 max-w-xl text-lg text-ink-muted">{{ s.message }}</p>
          <button type="button" class="btn btn-primary mt-8" (click)="retry.emit()">Réessayer</button>
        }
        <p class="mt-6">
          <a [routerLink]="backLink()" class="btn btn-ghost text-terracotta-700">
            <svg aria-hidden="true" viewBox="0 0 20 20" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <path d="M16 10H4M9 5l-5 5 5 5" />
            </svg>
            {{ backLabel() }}
          </a>
        </p>
      </section>
    }
  `,
})
export class DetailStatus {
  readonly state = input.required<LoadState<unknown>>();
  readonly notFoundTitle = input.required<string>();
  readonly notFoundText = input.required<string>();
  readonly unavailableTitle = input.required<string>();
  readonly backLink = input.required<string>();
  readonly backLabel = input.required<string>();
  readonly retry = output<void>();
}

/** Hero of a listing page: image (or zellige), breadcrumb, badge, name, destination link, extra facts, rating. */
@Component({
  selector: 'mt-listing-hero',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="listing-title" class="relative isolate overflow-hidden bg-cedar-950">
      @if (imageUrl(); as url) {
        <img
          [src]="url"
          alt=""
          fetchpriority="high"
          referrerpolicy="no-referrer"
          width="1600"
          height="900"
          class="animate-hero-zoom absolute inset-0 -z-20 size-full object-cover text-transparent"
        />
      } @else {
        <div aria-hidden="true" class="bg-zellige absolute inset-0 -z-20"></div>
      }
      <div aria-hidden="true" class="absolute inset-0 -z-10 bg-linear-to-t from-cedar-950/95 via-cedar-950/55 to-cedar-950/20"></div>

      <div class="container-page flex min-h-[22rem] flex-col justify-end pt-10 pb-10 sm:min-h-[28rem] lg:pb-14">
        <nav aria-label="Fil d'Ariane" class="animate-fade-up text-sm text-sand-200 [--focus-ring:var(--color-sand-100)]">
          <ol class="flex flex-wrap items-center gap-1.5">
            <li><a routerLink="/" class="rounded hover:text-white hover:underline">Accueil</a></li>
            <li aria-hidden="true">/</li>
            <li><a [routerLink]="sectionLink()" class="rounded hover:text-white hover:underline">{{ sectionLabel() }}</a></li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" class="font-medium text-white">{{ name() }}</li>
          </ol>
        </nav>
        <span class="animate-fade-up mt-6 inline-flex self-start rounded-full bg-sand-50/90 px-3 py-1 text-xs font-semibold text-cedar-800 [animation-delay:80ms]">
          {{ badge() }}
        </span>
        <h1 id="listing-title" class="animate-fade-up mt-3 max-w-4xl text-display font-semibold text-white [animation-delay:120ms]">
          {{ name() }}
        </h1>
        <p class="animate-fade-up mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-lg text-sand-100 [animation-delay:160ms] [--focus-ring:var(--color-sand-100)]">
          <a [routerLink]="destinationLink(destination().id)" class="rounded hover:text-white hover:underline">{{ destination().name }}</a>
          @if (destination().city !== destination().name) {
            <span aria-hidden="true" class="text-sand-300">·</span>
            <span>{{ destination().city }}</span>
          }
          <ng-content />
          @if (rating(); as r) {
            @if (r.status === 'success' && r.value.reviewCount > 0) {
              <span aria-hidden="true" class="text-sand-300">·</span>
              <span class="inline-flex items-center gap-1.5 font-semibold text-white">
                <svg aria-hidden="true" viewBox="0 0 20 20" class="size-5 text-sand-300" fill="currentColor"><path [attr.d]="starPath" /></svg>
                <span class="sr-only">Note des voyageurs :</span>
                {{ formatRating(r.value.averageRating) }}<span class="sr-only"> sur 5</span>
                <span class="font-normal text-sand-200">({{ r.value.reviewCount }} avis)</span>
              </span>
            }
          }
        </p>
      </div>
    </section>
  `,
})
export class ListingHero {
  readonly imageUrl = input<string | null>(null);
  readonly sectionLabel = input.required<string>();
  readonly sectionLink = input.required<string>();
  readonly name = input.required<string>();
  readonly badge = input.required<string>();
  readonly destination = input.required<DestinationSummary>();
  readonly rating = input<LoadState<RatingSummary> | null>(null);

  protected readonly destinationLink = destinationDetailLink;
  protected readonly formatRating = formatRating;
  protected readonly starPath = STAR_PATH;
}

/** Photo grid and video links of a listing; renders nothing without media. */
@Component({
  selector: 'mt-listing-gallery',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (photos().length > 0 || videos().length > 0) {
      <section aria-labelledby="listing-gallery-title">
        <h2 id="listing-gallery-title" class="text-3xl font-semibold">Galerie</h2>
        @if (photos().length > 0) {
          <ul class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            @for (photo of photos(); track photo.id; let first = $first) {
              <li class="overflow-hidden rounded-card bg-sand-200 shadow-card" [class]="first ? 'col-span-2 row-span-2' : ''">
                <figure class="group relative h-full">
                  <img
                    [src]="photo.url"
                    [alt]="photo.caption ?? ''"
                    loading="lazy"
                    decoding="async"
                    referrerpolicy="no-referrer"
                    width="600"
                    height="400"
                    class="aspect-[3/2] size-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                  @if (photo.caption) {
                    <figcaption class="absolute inset-x-0 bottom-0 bg-linear-to-t from-cedar-950/80 to-transparent px-4 pt-8 pb-3 text-sm text-white">
                      {{ photo.caption }}
                    </figcaption>
                  }
                </figure>
              </li>
            }
          </ul>
        }
        @if (videos().length > 0) {
          <ul class="mt-6 space-y-2">
            @for (video of videos(); track video.id) {
              <li>
                <a [href]="video.url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 rounded font-semibold text-terracotta-700 hover:underline">
                  <svg aria-hidden="true" viewBox="0 0 20 20" class="size-5" fill="currentColor"><path d="M6 4.5v11l9-5.5z" /></svg>
                  {{ video.caption || 'Voir la vidéo' }}<span class="sr-only"> (nouvel onglet)</span>
                </a>
              </li>
            }
          </ul>
        }
      </section>
    }
  `,
})
export class ListingGallery {
  readonly photos = input.required<readonly Media[]>();
  readonly videos = input.required<readonly Media[]>();
}

/** Latest visible reviews of a listing (loading, error, empty and list states). */
@Component({
  selector: 'mt-listing-reviews',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="listing-reviews-title">
      <h2 id="listing-reviews-title" class="text-3xl font-semibold">Avis des voyageurs</h2>
      @let list = state();
      @switch (list.status) {
        @case ('loading') {
          <p class="mt-4 text-ink-muted">Chargement des avis…</p>
        }
        @case ('error') {
          <p class="mt-4 text-ink-muted">Les avis n'ont pas pu être chargés.</p>
        }
        @case ('success') {
          @if (list.value.content.length === 0) {
            <p class="mt-4 text-ink-muted">{{ emptyText() }}</p>
          } @else {
            <ul class="mt-6 space-y-4">
              @for (review of list.value.content; track review.id) {
                <li class="rounded-card bg-white p-6 shadow-card">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <p class="font-semibold">{{ review.authorName }}</p>
                    <p class="text-sm text-ink-muted">{{ formatDate(review.createdAt) }}</p>
                  </div>
                  <p class="mt-1 flex items-center gap-0.5 text-terracotta-600">
                    <span class="sr-only">Note : {{ review.rating }} sur 5</span>
                    @for (star of stars; track star) {
                      <svg aria-hidden="true" viewBox="0 0 20 20" class="size-4" [class.text-sand-300]="star > review.rating" fill="currentColor">
                        <path [attr.d]="starPath" />
                      </svg>
                    }
                  </p>
                  @if (review.comment) {
                    <p class="mt-3 leading-relaxed whitespace-pre-line text-ink-muted">{{ review.comment }}</p>
                  }
                </li>
              }
            </ul>
            @if (list.value.totalElements > list.value.content.length) {
              <p class="mt-4 text-sm text-ink-muted">
                {{ list.value.content.length }} avis les plus récents sur {{ list.value.totalElements }}.
              </p>
            }
          }
        }
      }
    </section>
  `,
})
export class ListingReviews {
  readonly state = input.required<LoadState<PageResponse<Review>>>();
  readonly emptyText = input.required<string>();

  protected readonly stars = [1, 2, 3, 4, 5] as const;
  protected readonly starPath = STAR_PATH;
  protected readonly formatDate = formatLongDate;
}
