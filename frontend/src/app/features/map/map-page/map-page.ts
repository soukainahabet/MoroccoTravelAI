import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, expand, map, Observable, reduce, switchMap } from 'rxjs';

import { Destination } from '../../../core/api/destination';
import { DESTINATION_CATEGORY_LABELS, isDestinationCategory } from '../../../core/api/destination-category';
import { RatingSummary } from '../../../core/api/review';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { DestinationService } from '../../destinations/data-access/destination.service';
import { formatRating } from '../../destinations/destination-detail/detail-format';
import { PhotoCreditLine } from '../../destinations/photo-credit/photo-credit';
import { CARD_IMAGE_WIDTH } from '../../../shared/images/image-url';
import { RetryImage } from '../../../shared/images/retry-image';
import { PhotoDisplay } from '../../destinations/photo-credit/photo-display';
import { ReviewService } from '../../reviews/data-access/review.service';
import { filterDestinations, hasCoordinates, presentCategories, toMapPoint } from '../map-data';
import { MapView } from '../map-view/map-view';

/** Largest page accepted by the API: destinations are read page after page until the last one. */
const PAGE_SIZE = 100;

/**
 * `/map`: tourist map of Morocco built from the real destinations (`GET /api/destinations`) and their GPS
 * coordinates. Category filter and search are kept in the URL (`?category=&q=`); a destination without
 * coordinates gets no marker but stays in the list. Selecting a marker shows its card (rating loaded on demand).
 */
@Component({
  selector: 'mt-map-page',
  imports: [RouterLink, MapView, PhotoCreditLine, RetryImage],
  templateUrl: './map-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class MapPage {
  /** Query params, bound by the router. */
  readonly category = input<string>();
  readonly q = input<string>();

  private readonly destinationService = inject(DestinationService);
  private readonly reviews = inject(ReviewService);
  private readonly router = inject(Router);
  private readonly reload = signal(0);
  private readonly mapView = viewChild(MapView);

  protected readonly labels = DESTINATION_CATEGORY_LABELS;
  protected readonly rating = formatRating;

  protected readonly state = toSignal(
    toObservable(this.reload).pipe(switchMap(() => toLoadState(this.loadAll()))),
    { initialValue: LOADING as LoadState<Destination[]> },
  );

  private readonly all = computed(() => {
    const s = this.state();
    return s.status === 'success' ? s.value : [];
  });
  protected readonly activeCategory = computed(() => {
    const value = this.category();
    return isDestinationCategory(value) ? value : null;
  });
  protected readonly term = computed(() => this.q() ?? '');
  protected readonly categories = computed(() => presentCategories(this.all()));
  protected readonly results = computed(() => filterDestinations(this.all(), this.activeCategory(), this.term()));
  protected readonly points = computed(() => this.results().filter(hasCoordinates).map(toMapPoint));
  protected readonly withoutCoordinates = computed(() => this.results().length - this.points().length);

  protected readonly selectedId = signal<number | null>(null);
  protected readonly selected = computed(() => this.all().find((d) => d.id === this.selectedId()) ?? null);
  /** Photo of the panel (500 px, new attempts; hidden rather than replaced when given up). */
  protected readonly photo = new PhotoDisplay(CARD_IMAGE_WIDTH);
  protected readonly selectedImage = computed(() => this.photo.url(this.selected()?.imageUrl));
  /** Credit of the selected destination's photo when it is a reused one, once displayed. */
  protected readonly selectedCredit = computed(() => this.photo.credit(this.selectedImage()));
  protected readonly selectedRating = toSignal(
    toObservable(this.selectedId).pipe(
      switchMap((id) => (id === null ? EMPTY : toLoadState(this.reviews.destinationSummary(id)))),
    ),
    { initialValue: LOADING as LoadState<RatingSummary> },
  );

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }

  protected setCategory(value: string | null): void {
    this.updateUrl({ category: value });
  }

  protected search(value: string): void {
    this.updateUrl({ q: value.trim() || null });
  }

  protected clearFilters(): void {
    this.updateUrl({ category: null, q: null });
  }

  protected select(id: number): void {
    this.selectedId.set(id);
  }

  /** From the list: select and zoom on the marker. */
  protected show(destination: Destination): void {
    this.selectedId.set(destination.id);
    this.mapView()?.focus(destination.id);
  }

  protected resetView(): void {
    this.selectedId.set(null);
    this.mapView()?.resetView();
  }

  protected excerpt(text: string): string {
    return text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text;
  }

  private updateUrl(params: Record<string, string | null>): void {
    this.selectedId.set(null);
    void this.router.navigate([], { queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }

  private loadAll(): Observable<Destination[]> {
    const pageOf = (page: number) => this.destinationService.search({}, { page, size: PAGE_SIZE, sort: 'name,asc' });
    return pageOf(0).pipe(
      expand((page) => (page.last || page.content.length === 0 ? EMPTY : pageOf(page.number + 1))),
      map((page) => page.content),
      reduce((all, content) => [...all, ...content], [] as Destination[]),
    );
  }
}
