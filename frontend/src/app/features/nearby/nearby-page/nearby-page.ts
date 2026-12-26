import { HttpErrorResponse } from '@angular/common/http';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { NEARBY_PLACE_TYPES, NEARBY_TYPE_LABELS, NearbyPlace, NearbyPlaceType, NearbyResponse } from '../../../core/api/nearby';
import { geoErrorMessages, RETRYABLE_GEO_ERRORS } from '../../../core/geo/geo-messages';
import { GeoErrorReason, GeolocationService, GeoPosition } from '../../../core/geo/geolocation.service';
import { errorMessage } from '../../../core/http/api-error';
import { formatPeriod } from '../../catalog/shared/catalog-format';
import { MapView } from '../../map/map-view/map-view';
import { AroundLandmark } from '../around-landmark/around-landmark';
import { NearbyService } from '../data-access/nearby.service';
import {
  categoryLabel,
  DEFAULT_RADIUS_KM,
  detailLink,
  formatDistance,
  hasValidPosition,
  NEARBY_POSITION_DECIMALS,
  RADIUS_OPTIONS,
  sortedByDistance,
  toMapPoints,
} from './nearby-format';

export type NearbyState =
  | { readonly status: 'idle' }
  | { readonly status: 'locating' }
  | { readonly status: 'loading' }
  | { readonly status: 'success'; readonly response: NearbyResponse }
  | { readonly status: 'geo-error'; readonly reason: GeoErrorReason }
  | { readonly status: 'api-error'; readonly message: string; readonly retryable: boolean };

export const NEARBY_GEO_MESSAGES = geoErrorMessages({
  unavailable: 'les lieux autour de vous ne peuvent pas être affichés',
  toEnable: 'explorer les lieux autour de vous',
});

/**
 * `/nearby`: real catalog places around the user (`GET /api/nearby`), sorted by the distance computed by the
 * server. The position is read only after a click, rounded to 0.001°, kept in this component's memory only (never
 * stored), and reused when the filters or the radius change — the browser is not asked again.
 */
@Component({
  selector: 'mt-nearby-page',
  imports: [RouterLink, MapView, AroundLandmark],
  templateUrl: './nearby-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class NearbyPage {
  private readonly geolocation = inject(GeolocationService);
  private readonly api = inject(NearbyService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly types = NEARBY_PLACE_TYPES;
  protected readonly typeLabels = NEARBY_TYPE_LABELS;
  protected readonly radiusOptions = RADIUS_OPTIONS;
  protected readonly geoMessages = NEARBY_GEO_MESSAGES;
  protected readonly retryableGeo = RETRYABLE_GEO_ERRORS;
  protected readonly detailLink = detailLink;
  protected readonly formatDistance = formatDistance;
  protected readonly categoryLabel = categoryLabel;
  protected readonly formatPeriod = formatPeriod;
  protected readonly landmarkKey = landmarkKey;

  protected readonly state = signal<NearbyState>({ status: 'idle' });
  protected readonly radiusKm = signal(DEFAULT_RADIUS_KM);
  /** Selected types; all of them by default (never empty). */
  protected readonly selectedTypes = signal<ReadonlySet<NearbyPlaceType>>(new Set(NEARBY_PLACE_TYPES));
  protected readonly allTypes = computed(() => this.selectedTypes().size === NEARBY_PLACE_TYPES.length);
  /** Index of the selected place in the list (also the marker id). */
  protected readonly selectedIndex = signal<number | null>(null);

  /** Every type in one list, ordered by distance only (no grouping by type or category), without duplicates. */
  protected readonly places = computed(() => {
    const s = this.state();
    return s.status === 'success' ? sortedByDistance(s.response.places) : [];
  });
  /** Markers built from the displayed list itself: list and map can never disagree. */
  protected readonly points = computed(() => toMapPoints(this.places()));

  /** Place of the list (any type) whose "Réserver à proximité" panel is open. */
  protected readonly landmark = signal<NearbyPlace | null>(null);
  /** Key of the place whose coordinates were missing or invalid on the last click (message under its card). */
  protected readonly positionErrorKey = signal<string | null>(null);

  /** Rounded position of the last successful reading; memory only. */
  private position: GeoPosition | null = null;
  /** Only the latest request may update the page (filters can change while a search is running). */
  private requestId = 0;

  protected busy(): boolean {
    const status = this.state().status;
    return status === 'locating' || status === 'loading';
  }

  /** Click on "Explorer autour de moi" / "Actualiser ma position" / "Réessayer" after a GPS failure. */
  async locate(): Promise<void> {
    if (this.busy()) return;
    const id = ++this.requestId;
    this.state.set({ status: 'locating' });
    const result = await this.geolocation.currentPosition(NEARBY_POSITION_DECIMALS);
    if (id !== this.requestId) return;
    if (result.status === 'error') {
      this.state.set({ status: 'geo-error', reason: result.reason });
      return;
    }
    this.position = result.position;
    await this.search();
  }

  /** New search with the known position (filters, radius, retry after an API error): no new GPS request. */
  async search(): Promise<void> {
    const position = this.position;
    if (!position) return;
    const id = ++this.requestId;
    this.state.set({ status: 'loading' });
    this.selectedIndex.set(null);
    this.positionErrorKey.set(null);
    try {
      const response = await firstValueFrom(
        this.api.search({
          latitude: position.latitude,
          longitude: position.longitude,
          radiusKm: this.radiusKm(),
          types: this.allTypes() ? undefined : [...this.selectedTypes()],
        }),
      );
      if (id === this.requestId) this.state.set({ status: 'success', response });
    } catch (error) {
      if (id === this.requestId) this.state.set({ status: 'api-error', ...apiError(error) });
    }
  }

  protected setRadius(value: string): void {
    const radius = Number(value);
    if (!RADIUS_OPTIONS.includes(radius) || radius === this.radiusKm()) return;
    this.radiusKm.set(radius);
    void this.search();
  }

  protected showAllTypes(): void {
    if (this.allTypes()) return;
    this.selectedTypes.set(new Set(NEARBY_PLACE_TYPES));
    void this.search();
  }

  /** Toggles a type; the last selected type cannot be removed (an empty filter would mean "everything"). */
  protected toggleType(type: NearbyPlaceType): void {
    const next = new Set(this.selectedTypes());
    if (this.allTypes()) {
      next.clear();
      next.add(type);
    } else if (next.has(type)) {
      if (next.size === 1) return;
      next.delete(type);
    } else {
      next.add(type);
    }
    this.selectedTypes.set(next);
    void this.search();
  }

  protected isTypeShown(type: NearbyPlaceType): boolean {
    return !this.allTypes() && this.selectedTypes().has(type);
  }

  protected select(index: number): void {
    this.selectedIndex.set(index);
  }

  /** "Réserver à proximité" on any card: services around this place's own coordinates. */
  protected openAround(place: NearbyPlace): void {
    if (!hasValidPosition(place)) {
      // Explained under the card instead of opening a panel that could not search anything.
      this.positionErrorKey.set(landmarkKey(place));
      return;
    }
    this.positionErrorKey.set(null);
    this.landmark.set(place);
  }

  /** Closes the panel and gives the focus back to the button that opened it. */
  protected closeAround(): void {
    const opened = this.landmark();
    this.landmark.set(null);
    if (!opened) return;
    afterNextRender(
      () =>
        this.host.nativeElement.querySelector<HTMLElement>(`[data-around-landmark="${landmarkKey(opened)}"]`)?.focus(),
      { injector: this.injector },
    );
  }
}

/** `TYPE-id`: a destination and an activity may share a database id. */
function landmarkKey(place: Pick<NearbyPlace, 'type' | 'id'>): string {
  return `${place.type}-${place.id}`;
}

function apiError(error: unknown): { message: string; retryable: boolean } {
  const httpStatus = error instanceof HttpErrorResponse ? error.status : null;
  if (httpStatus === 400) {
    // e.g. "Exploration à proximité disponible uniquement pour une position au Maroc": retrying changes nothing.
    return { message: errorMessage(error), retryable: false };
  }
  if (httpStatus === 404 || httpStatus === 401 || httpStatus === 403) {
    // GET /api/nearby is public: 404 or 401 means the running server does not expose it (e.g. not up to date).
    return {
      message: `L’exploration à proximité n’est pas disponible sur le serveur pour le moment (erreur ${httpStatus}).`,
      retryable: true,
    };
  }
  return { message: errorMessage(error), retryable: true };
}
