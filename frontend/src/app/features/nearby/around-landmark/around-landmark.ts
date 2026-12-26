import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { NEARBY_TYPE_LABELS, NearbyPlace } from '../../../core/api/nearby';
import { ReservableType } from '../../../core/api/reservation';
import { errorMessage } from '../../../core/http/api-error';
import { CARD_IMAGE_WIDTH } from '../../../shared/images/image-url';
import { RetryImage } from '../../../shared/images/retry-image';
import { ZelligePlaceholder } from '../../../shared/images/zellige-placeholder';
import { formatPeriod } from '../../catalog/shared/catalog-format';
import { PhotoCreditLine } from '../../destinations/photo-credit/photo-credit';
import { PhotoDisplay } from '../../destinations/photo-credit/photo-display';
import { ReservationForm } from '../../reservations/reservation-form/reservation-form';
import { NearbyService } from '../data-access/nearby.service';
import {
  categoryLabel,
  DEFAULT_LANDMARK_RADIUS_KM,
  detailLink,
  formatDistance,
  LANDMARK_RADIUS_OPTIONS,
  LANDMARK_RESULTS_LIMIT,
  NEARBY_SERVICE_TYPES,
  NearbyServiceType,
  placesAroundLandmark,
  priceLabel,
} from '../nearby-page/nearby-format';

export type CategoryState =
  | { readonly status: 'loading' }
  | { readonly status: 'success'; readonly places: readonly NearbyPlace[]; readonly truncated: boolean }
  | { readonly status: 'error'; readonly message: string; readonly retryable: boolean };

/** Why a category cannot be booked online: the reservation system only covers accommodations and activities. */
export const NOT_RESERVABLE_MESSAGES: Readonly<Partial<Record<NearbyServiceType, string>>> = {
  RESTAURANT: 'Réservation en ligne non proposée pour les restaurants : consultez la fiche pour les coordonnées.',
  EVENT: 'Réservation en ligne non proposée pour les événements : consultez la fiche pour les modalités.',
};

/**
 * "Réserver à proximité" panel of a landmark of `/nearby`: accommodations, restaurants, activities and events
 * around the landmark's own coordinates (not the user's position), from the public `GET /api/nearby` (published
 * services with valid coordinates, upcoming events). Each category is loaded when its tab is first shown, and kept
 * until the radius changes. Booking reuses the existing reservation form (`POST /api/reservations`), for the types
 * the backend accepts (accommodations and activities).
 */
@Component({
  selector: 'mt-around-landmark',
  imports: [RouterLink, RetryImage, ZelligePlaceholder, PhotoCreditLine, ReservationForm],
  templateUrl: './around-landmark.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'close()' },
})
export class AroundLandmark {
  /** The selected place of the nearby list (any type), with its exact coordinates. */
  readonly landmark = input.required<NearbyPlace>();
  readonly closed = output<void>();

  private readonly api = inject(NearbyService);
  private readonly injector = inject(Injector);
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');

  protected readonly types = NEARBY_SERVICE_TYPES;
  protected readonly typeLabels = NEARBY_TYPE_LABELS;
  protected readonly radiusOptions = LANDMARK_RADIUS_OPTIONS;
  protected readonly notReservable = NOT_RESERVABLE_MESSAGES;
  protected readonly detailLink = detailLink;
  protected readonly formatDistance = formatDistance;
  protected readonly categoryLabel = categoryLabel;
  protected readonly priceLabel = priceLabel;
  protected readonly formatPeriod = formatPeriod;
  protected readonly photo = new PhotoDisplay(CARD_IMAGE_WIDTH);

  protected readonly activeType = signal<NearbyServiceType>('ACCOMMODATION');
  protected readonly radiusKm = signal(DEFAULT_LANDMARK_RADIUS_KM);
  protected readonly categories = signal<Partial<Record<NearbyServiceType, CategoryState>>>({});
  /** `type-id` of the place whose reservation form is open (one at a time). */
  protected readonly bookingKey = signal<string | null>(null);
  protected readonly active = computed(() => this.categories()[this.activeType()] ?? { status: 'loading' as const });

  /** Latest request per category: an answer for an older radius is ignored. */
  private readonly requestIds: Partial<Record<NearbyServiceType, number>> = {};
  private requestCounter = 0;

  constructor() {
    afterNextRender(() => {
      this.panel().nativeElement.focus();
      void this.load(this.activeType());
    });
  }

  close(): void {
    this.closed.emit();
  }

  protected selectType(type: NearbyServiceType): void {
    this.activeType.set(type);
    this.bookingKey.set(null);
    const state = this.categories()[type];
    if (!state || state.status === 'error') void this.load(type);
  }

  /** Arrow keys, Home and End move between the tabs (WAI-ARIA tabs pattern). */
  protected onTabKeydown(event: KeyboardEvent, index: number): void {
    const last = this.types.length - 1;
    const target =
      event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : event.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : null;
    if (target === null) return;
    event.preventDefault();
    this.selectType(this.types[target]);
    afterNextRender(() => this.panel().nativeElement.querySelector<HTMLElement>(`#around-tab-${this.types[target]}`)?.focus(), {
      injector: this.injector,
    });
  }

  protected setRadius(value: string): void {
    const radius = Number(value);
    if (!LANDMARK_RADIUS_OPTIONS.includes(radius) || radius === this.radiusKm()) return;
    this.radiusKm.set(radius);
    this.categories.set({});
    this.bookingKey.set(null);
    void this.load(this.activeType());
  }

  protected toggleBooking(place: NearbyPlace): void {
    const key = placeKey(place);
    this.bookingKey.update((current) => (current === key ? null : key));
  }

  protected isBooking(place: NearbyPlace): boolean {
    return this.bookingKey() === placeKey(place);
  }

  protected readonly placeKey = placeKey;

  /** Type accepted by `POST /api/reservations` (accommodations and activities), or null. */
  protected reservableType(place: NearbyPlace): ReservableType | null {
    return place.type === 'ACCOMMODATION' || place.type === 'ACTIVITY' ? place.type : null;
  }

  /** Keeps keyboard focus inside the dialog. */
  protected trapFocus(event: KeyboardEvent): void {
    if (event.key !== 'Tab') return;
    const focusable = [
      ...this.panel().nativeElement.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
      ),
    ];
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const current = document.activeElement;
    if (event.shiftKey && (current === first || current === this.panel().nativeElement)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /** Retry of the active category after an error. */
  protected retry(): void {
    void this.load(this.activeType());
  }

  private async load(type: NearbyServiceType): Promise<void> {
    const landmark = this.landmark();
    const radius = this.radiusKm();
    const id = ++this.requestCounter;
    this.requestIds[type] = id;
    this.setCategory(type, { status: 'loading' });
    try {
      const response = await firstValueFrom(
        this.api.search({
          latitude: landmark.latitude,
          longitude: landmark.longitude,
          // The server measures from a position rounded to 0.001° (~100 m): ask one more kilometre, then keep the
          // exact radius around the landmark itself.
          radiusKm: Math.min(50, radius + 1),
          limit: LANDMARK_RESULTS_LIMIT,
          types: [type],
        }),
      );
      if (this.requestIds[type] !== id) return;
      const places = placesAroundLandmark(
        landmark,
        // The selected place itself is not a service around it.
        response.places.filter((place) => place.type === type && placeKey(place) !== placeKey(landmark)),
        radius,
      );
      this.setCategory(type, { status: 'success', places, truncated: response.truncated });
    } catch (error) {
      if (this.requestIds[type] !== id) return;
      this.setCategory(type, { status: 'error', ...apiError(error) });
    }
  }

  private setCategory(type: NearbyServiceType, state: CategoryState): void {
    this.categories.update((current) => ({ ...current, [type]: state }));
  }
}

function placeKey(place: Pick<NearbyPlace, 'type' | 'id'>): string {
  return `${place.type}-${place.id}`;
}

function apiError(error: unknown): { message: string; retryable: boolean } {
  const status = error instanceof HttpErrorResponse ? error.status : null;
  if (status === 400) return { message: errorMessage(error), retryable: false };
  if (status === 0) {
    return { message: 'Le serveur est injoignable. Vérifiez votre connexion puis réessayez.', retryable: true };
  }
  if (status === 401 || status === 403 || status === 404) {
    return {
      message: `La recherche à proximité n’est pas disponible sur le serveur pour le moment (erreur ${status}).`,
      retryable: true,
    };
  }
  return { message: errorMessage(error), retryable: true };
}
