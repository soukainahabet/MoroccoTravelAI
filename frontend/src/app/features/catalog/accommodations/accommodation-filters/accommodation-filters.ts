import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { Destination } from '../../../../core/api/destination';
import {
  ACCOMMODATION_TYPE_LABELS,
  AccommodationQuery,
  AccommodationType,
  isAccommodationType,
} from '../../../../core/api/listing';
import {
  AccommodationListParams,
  hasActiveFilters,
  isAccommodationSort,
  parseMaxPrice,
  SORT_OPTIONS,
  STAR_OPTIONS,
} from '../accommodation-url';

type FilterKey = keyof AccommodationQuery;

const PRICE_FORMAT = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const CENTS_FORMAT = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Price limit as written in French: "1 200 MAD", "750,50 MAD". */
export function formatPriceLimit(value: number): string {
  return `${(Number.isInteger(value) ? PRICE_FORMAT : CENTS_FORMAT).format(value)} MAD`;
}

interface ActiveFilter {
  readonly key: FilterKey;
  readonly label: string;
}

/**
 * Search and filters of the accommodations catalog. Stateless towards the URL: it receives the current params
 * and emits the next ones (always back to page 1); the page component writes them to the URL.
 */
@Component({
  selector: 'mt-accommodation-filters',
  imports: [ReactiveFormsModule],
  templateUrl: './accommodation-filters.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccommodationFilters {
  readonly params = input.required<AccommodationListParams>();
  /** Destinations offered in the destination filter (loaded by the page, from the API). */
  readonly destinations = input<readonly Destination[]>([]);
  /** True when the destination list could not be loaded: the filter is then disabled. */
  readonly destinationsUnavailable = input(false);
  readonly paramsChange = output<AccommodationListParams>();

  protected readonly types = Object.entries(ACCOMMODATION_TYPE_LABELS) as [AccommodationType, string][];
  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly starOptions = STAR_OPTIONS;
  protected readonly form = inject(NonNullableFormBuilder).group({ name: '', maxPrice: '' });
  protected readonly priceError = signal(false);

  protected readonly activeFilters = computed<ActiveFilter[]>(() => {
    const { name, destinationId, accommodationType, minStars, maxPrice } = this.params().query;
    const filters: ActiveFilter[] = [];
    if (name) filters.push({ key: 'name', label: `Nom : ${name}` });
    if (destinationId) filters.push({ key: 'destinationId', label: `Destination : ${this.destinationName(destinationId)}` });
    if (accommodationType) filters.push({ key: 'accommodationType', label: `Type : ${ACCOMMODATION_TYPE_LABELS[accommodationType]}` });
    if (minStars) filters.push({ key: 'minStars', label: minStars === 5 ? '5 étoiles' : `${minStars} étoile${minStars > 1 ? 's' : ''} et plus` });
    if (maxPrice) filters.push({ key: 'maxPrice', label: `Jusqu’à ${formatPriceLimit(maxPrice)} / nuit` });
    return filters;
  });
  protected readonly hasFilters = computed(() => hasActiveFilters(this.params().query));

  /** The selected destination, kept selectable even when it is missing from the loaded list. */
  protected readonly unlistedDestination = computed(() => {
    const id = this.params().query.destinationId;
    return id !== undefined && !this.destinations().some((d) => d.id === id) ? id : null;
  });

  constructor() {
    // The URL is the source of truth: the text fields follow it (back/forward, filter removal, reset).
    effect(() => {
      const { name, maxPrice } = this.params().query;
      this.form.setValue({ name: name ?? '', maxPrice: maxPrice === undefined ? '' : String(maxPrice).replace('.', ',') });
      this.priceError.set(false);
    });
  }

  protected submitSearch(): void {
    const { name, maxPrice: rawPrice } = this.form.getRawValue();
    const maxPrice = parseMaxPrice(rawPrice);
    if (rawPrice.trim() !== '' && maxPrice === undefined) {
      this.priceError.set(true);
      return;
    }
    this.priceError.set(false);
    this.emitQuery({ name: name.trim() || undefined, maxPrice });
  }

  protected selectDestination(value: string): void {
    const id = Number(value);
    this.emitQuery({ destinationId: Number.isSafeInteger(id) && id > 0 ? id : undefined });
  }

  protected selectType(value: string): void {
    this.emitQuery({ accommodationType: isAccommodationType(value) ? value : undefined });
  }

  protected selectMinStars(value: string): void {
    const stars = Number(value);
    this.emitQuery({ minStars: STAR_OPTIONS.some((option) => option === stars) ? stars : undefined });
  }

  protected selectSort(value: string): void {
    if (isAccommodationSort(value)) {
      this.paramsChange.emit({ ...this.params(), sort: value, page: 1 });
    }
  }

  protected remove(key: FilterKey): void {
    this.emitQuery({ [key]: undefined });
  }

  protected resetFilters(): void {
    this.paramsChange.emit({ ...this.params(), query: {}, page: 1 });
  }

  protected destinationName(id: number): string {
    return this.destinations().find((d) => d.id === id)?.name ?? `n° ${id}`;
  }

  private emitQuery(patch: AccommodationQuery): void {
    const params = this.params();
    this.paramsChange.emit({ ...params, query: { ...params.query, ...patch }, page: 1 });
  }
}
