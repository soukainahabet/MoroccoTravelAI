import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';

import { Destination } from '../../../core/api/destination';
import {
  CatalogListParams,
  CatalogQuery,
  CatalogUrlConfig,
  FilterField,
  FilterValue,
  hasActiveCatalogFilters,
  parseFieldValue,
} from './catalog-url';

interface ActiveFilter {
  readonly key: string;
  readonly label: string;
}

/** Fields typed then submitted together (search form); the other fields apply as soon as they change. */
const TYPED_KINDS = new Set(['text', 'price', 'date']);

const FIELD_ERRORS: Readonly<Record<string, string>> = {
  price: 'Indiquez un montant positif, par exemple 300.',
  date: 'Indiquez une date valide.',
};

/**
 * Search and filters of a catalog list page, generated from its field configuration. Stateless towards the URL:
 * it receives the current params and emits the next ones (always back to page 1).
 */
@Component({
  selector: 'mt-catalog-filters',
  templateUrl: './catalog-filters.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogFilters {
  readonly config = input.required<CatalogUrlConfig>();
  readonly params = input.required<CatalogListParams>();
  /** Accessible name of the search form ("Rechercher un restaurant"). */
  readonly searchLabel = input.required<string>();
  /** Destinations offered by a `destination` field (loaded by the page, from the API). */
  readonly destinations = input<readonly Destination[]>([]);
  readonly destinationsUnavailable = input(false);
  readonly paramsChange = output<CatalogListParams>();

  protected readonly typedFields = computed(() => this.config().fields.filter((f) => TYPED_KINDS.has(f.kind)));
  protected readonly selectFields = computed(() => this.config().fields.filter((f) => !TYPED_KINDS.has(f.kind)));

  /** Text typed in the search form, keyed by field; reset from the URL whenever it changes. */
  protected readonly draft = signal<Partial<Record<string, string>>>({});
  protected readonly fieldErrors = signal<Record<string, string>>({});
  protected readonly formError = signal<string | null>(null);

  protected readonly activeFilters = computed<ActiveFilter[]>(() => {
    const query = this.params().query;
    return this.config()
      .fields.filter((field) => query[field.key] !== undefined)
      .map((field) => ({ key: field.key, label: this.chipLabel(field, query[field.key]!) }));
  });
  protected readonly hasFilters = computed(() => hasActiveCatalogFilters(this.params().query));

  constructor() {
    // The URL is the source of truth: the typed fields follow it (back/forward, filter removal, reset).
    effect(() => {
      const query = this.params().query;
      this.draft.set(Object.fromEntries(this.typedFields().map((f) => [f.key, this.display(f, query[f.key])])));
      this.fieldErrors.set({});
      this.formError.set(null);
    });
  }

  protected fieldId(field: FilterField): string {
    return `catalog-filter-${field.key}`;
  }

  protected setDraft(key: string, value: string): void {
    this.draft.update((draft) => ({ ...draft, [key]: value }));
  }

  protected submitSearch(): void {
    const errors: Record<string, string> = {};
    const patch: Record<string, FilterValue | undefined> = {};
    for (const field of this.typedFields()) {
      const raw = this.draft()[field.key] ?? '';
      const value = parseFieldValue(field, raw);
      if (raw.trim() !== '' && value === undefined) {
        errors[field.key] = FIELD_ERRORS[field.kind] ?? 'Valeur invalide.';
      }
      patch[field.key] = value;
    }
    this.fieldErrors.set(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    const query: CatalogQuery = { ...this.params().query, ...patch };
    const crossError = this.config().validate?.(query) ?? null;
    this.formError.set(crossError);
    if (crossError === null) {
      this.emitQuery(query);
    }
  }

  protected select(field: FilterField, raw: string): void {
    this.emitQuery({ ...this.params().query, [field.key]: parseFieldValue(field, raw) });
  }

  protected selectSort(value: string): void {
    if (this.config().sortOptions.some((option) => option.value === value)) {
      this.paramsChange.emit({ ...this.params(), sort: value, page: 1 });
    }
  }

  protected remove(key: string): void {
    this.emitQuery({ ...this.params().query, [key]: undefined });
  }

  protected resetFilters(): void {
    this.paramsChange.emit({ ...this.params(), query: {}, page: 1 });
  }

  protected destinationName(id: FilterValue): string {
    return this.destinations().find((d) => d.id === id)?.name ?? `n° ${id}`;
  }

  /** The selected destination, kept selectable even when it is missing from the loaded list. */
  protected unlistedDestination(field: FilterField): FilterValue | null {
    const id = this.params().query[field.key];
    return id !== undefined && !this.destinations().some((d) => d.id === id) ? id : null;
  }

  private chipLabel(field: FilterField, value: FilterValue): string {
    return field.kind === 'destination' ? field.chip(this.destinationName(value)) : field.chip(value);
  }

  /** Value shown in a typed field: French decimal comma for prices. */
  private display(field: FilterField, value: FilterValue | undefined): string {
    if (value === undefined) {
      return '';
    }
    return field.kind === 'price' ? String(value).replace('.', ',') : String(value);
  }

  private emitQuery(query: CatalogQuery): void {
    this.formError.set(null);
    this.paramsChange.emit({ ...this.params(), query, page: 1 });
  }
}
