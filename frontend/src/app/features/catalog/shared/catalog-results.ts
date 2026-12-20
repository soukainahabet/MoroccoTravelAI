import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  ElementRef,
  input,
  output,
  TemplateRef,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { PageResponse } from '../../../core/api/page';
import { Pagination } from '../../../shared/components/pagination/pagination';

export type CatalogListState<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'success'; readonly page: PageResponse<T> };

/** French wording of a listing type, for counts and empty states. */
export interface CatalogNoun {
  /** "restaurant" */
  readonly singular: string;
  /** "restaurants" */
  readonly plural: string;
  /** "Aucun restaurant" / "Aucune activité" */
  readonly none: string;
}

/**
 * Results area of a catalog list page: live count heading, loading skeleton, error with retry, empty states
 * (with or without filters), the cards (projected template) and the pagination links.
 */
@Component({
  selector: 'mt-catalog-results',
  imports: [NgTemplateOutlet, Pagination],
  templateUrl: './catalog-results.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogResults<T extends { id: number }> {
  readonly state = input.required<CatalogListState<T>>();
  /** Current page, 1-based. */
  readonly page = input.required<number>();
  readonly hasFilters = input.required<boolean>();
  readonly noun = input.required<CatalogNoun>();
  /** Prefix of the element ids (`restaurants` → `restaurants-results-title`). */
  readonly idPrefix = input.required<string>();
  readonly retry = output<void>();
  readonly resetFilters = output<void>();

  protected readonly card = contentChild.required<TemplateRef<{ $implicit: T }>>(TemplateRef);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');

  protected readonly skeletons = Array.from({ length: 6 }, (_, index) => index);
  protected readonly titleId = computed(() => `${this.idPrefix()}-results-title`);

  protected countLabel(page: PageResponse<T>): string {
    return page.totalElements === 1 ? `1 ${this.noun().singular}` : `${page.totalElements} ${this.noun().plural}`;
  }

  /** Brings keyboard and screen reader users back to the top of the results (after a page change). */
  focus(): void {
    this.heading()?.nativeElement.focus();
  }
}
