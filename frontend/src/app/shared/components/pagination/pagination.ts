import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** A page number, or a gap between non-adjacent page numbers. */
export type PaginationItem = number | 'gap';

/**
 * Builds the visible page numbers: first, last, current and its neighbours, with gaps in between.
 * A gap that would hide a single page shows that page instead.
 */
export function paginationItems(current: number, total: number): PaginationItem[] {
  const pages = [...new Set([1, current - 1, current, current + 1, total])]
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b);
  const items: PaginationItem[] = [];
  let previous = 0;
  for (const page of pages) {
    if (page - previous === 2) {
      items.push(previous + 1);
    } else if (page - previous > 2) {
      items.push('gap');
    }
    items.push(page);
    previous = page;
  }
  return items;
}

/**
 * Page navigation made of real links (`?page=n`, 1-based), merged into the current URL so that
 * other query params (filters, sort) are kept. Page 1 removes the parameter.
 */
@Component({
  selector: 'mt-pagination',
  imports: [RouterLink],
  templateUrl: './pagination.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pagination {
  /** Current page, 1-based. */
  readonly page = input.required<number>();
  readonly totalPages = input.required<number>();
  /** Accessible name of the navigation landmark. */
  readonly label = input('Pagination');

  protected readonly items = computed(() => paginationItems(this.page(), this.totalPages()));
  protected readonly hasPrevious = computed(() => this.page() > 1);
  protected readonly hasNext = computed(() => this.page() < this.totalPages());

  protected pageParams(page: number): { page: number | null } {
    return { page: page > 1 ? page : null };
  }
}
