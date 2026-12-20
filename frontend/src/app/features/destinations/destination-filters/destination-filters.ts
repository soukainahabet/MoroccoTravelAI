import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { DESTINATION_CATEGORY_LABELS, DestinationCategory, isDestinationCategory } from '../../../core/api/destination-category';
import { DestinationSearchQuery } from '../../../core/api/destination-search';
import { DestinationListParams, hasActiveFilters, isDestinationSort, SORT_OPTIONS } from '../destination-url';

type FilterKey = keyof DestinationSearchQuery;

interface ActiveFilter {
  readonly key: FilterKey;
  readonly label: string;
}

/**
 * Search and filters of the catalog. Stateless towards the URL: it receives the current params and
 * emits the next ones (always back to page 1); the page component writes them to the URL.
 */
@Component({
  selector: 'mt-destination-filters',
  imports: [ReactiveFormsModule],
  templateUrl: './destination-filters.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DestinationFilters {
  readonly params = input.required<DestinationListParams>();
  readonly paramsChange = output<DestinationListParams>();

  protected readonly categories = Object.entries(DESTINATION_CATEGORY_LABELS) as [DestinationCategory, string][];
  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly form = inject(NonNullableFormBuilder).group({ name: '' });

  protected readonly activeFilters = computed<ActiveFilter[]>(() => {
    const { name, city, region, category } = this.params().query;
    const filters: ActiveFilter[] = [];
    if (name) filters.push({ key: 'name', label: `Nom : ${name}` });
    if (category) filters.push({ key: 'category', label: `Catégorie : ${DESTINATION_CATEGORY_LABELS[category]}` });
    if (city) filters.push({ key: 'city', label: `Ville : ${city}` });
    if (region) filters.push({ key: 'region', label: `Région : ${region}` });
    return filters;
  });
  protected readonly hasFilters = computed(() => hasActiveFilters(this.params().query));

  constructor() {
    // The URL is the source of truth: the text field follows it (back/forward, filter removal, reset).
    effect(() => this.form.controls.name.setValue(this.params().query.name ?? ''));
  }

  protected submitName(): void {
    this.emitQuery({ name: this.form.controls.name.value.trim() || undefined });
  }

  protected selectCategory(value: string): void {
    this.emitQuery({ category: isDestinationCategory(value) ? value : undefined });
  }

  protected selectSort(value: string): void {
    if (isDestinationSort(value)) {
      this.paramsChange.emit({ ...this.params(), sort: value, page: 1 });
    }
  }

  protected remove(key: FilterKey): void {
    this.emitQuery({ [key]: undefined });
  }

  protected resetFilters(): void {
    this.paramsChange.emit({ ...this.params(), query: {}, page: 1 });
  }

  private emitQuery(patch: DestinationSearchQuery): void {
    const params = this.params();
    this.paramsChange.emit({ ...params, query: { ...params.query, ...patch }, page: 1 });
  }
}
