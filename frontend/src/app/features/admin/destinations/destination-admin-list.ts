import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { combineLatest, switchMap } from 'rxjs';

import { Destination } from '../../../core/api/destination';
import { DESTINATION_CATEGORY_LABELS, DestinationCategory, isDestinationCategory } from '../../../core/api/destination-category';
import { PageResponse } from '../../../core/api/page';
import { errorMessage } from '../../../core/http/api-error';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { AdminDestinationService } from '../data-access/admin-destination.service';
import { AdminAlert, Notice } from '../shared/admin-alert';
import { FILTER_CLASS, pageIndex } from '../shared/admin-form';
import { ConfirmDialog } from '../shared/confirm-dialog';

const PAGE_SIZE = 20;

/** `/admin/destinations`: search, create, edit and delete destinations. */
@Component({
  selector: 'mt-destination-admin-list',
  imports: [RouterLink, Pagination, ConfirmDialog, AdminAlert],
  templateUrl: './destination-admin-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DestinationAdminList {
  /** Query params bound by the router. */
  readonly page = input<string>();
  readonly name = input<string>();
  readonly category = input<string>();

  private readonly destinations = inject(AdminDestinationService);
  private readonly router = inject(Router);
  private readonly reload = signal(0);

  protected readonly categoryLabels = DESTINATION_CATEGORY_LABELS;
  protected readonly categories = Object.keys(DESTINATION_CATEGORY_LABELS) as DestinationCategory[];
  protected readonly filterClass = FILTER_CLASS;

  protected readonly query = computed(() => ({
    name: this.name()?.trim() || undefined,
    category: isDestinationCategory(this.category()) ? (this.category() as DestinationCategory) : undefined,
  }));
  private readonly pageIdx = computed(() => pageIndex(this.page()));

  protected readonly state = toSignal(
    combineLatest([toObservable(this.query), toObservable(this.pageIdx), toObservable(this.reload)]).pipe(
      switchMap(([query, page]) => toLoadState(this.destinations.list(query, { page, size: PAGE_SIZE, sort: 'name,asc' }))),
    ),
    { initialValue: LOADING as LoadState<PageResponse<Destination>> },
  );

  protected readonly notice = signal<Notice | null>(null);
  protected readonly pendingDelete = signal<Destination | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  protected search(name: string, category: string): void {
    void this.router.navigate([], {
      queryParams: { name: name.trim() || null, category: category || null, page: null },
    });
  }

  protected clearFilters(): void {
    void this.router.navigate([], { queryParams: {} });
  }

  protected askDelete(destination: Destination): void {
    this.deleteError.set(null);
    this.pendingDelete.set(destination);
  }

  protected cancelDelete(): void {
    this.pendingDelete.set(null);
  }

  protected confirmDelete(): void {
    const destination = this.pendingDelete();
    if (!destination) return;
    this.deleting.set(true);
    this.deleteError.set(null);
    this.destinations.delete(destination.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.pendingDelete.set(null);
        this.notice.set({ kind: 'success', message: `La destination « ${destination.name} » a été supprimée.` });
        this.retry();
      },
      error: (error: unknown) => {
        this.deleting.set(false);
        // e.g. 409: listings still belong to the destination.
        this.deleteError.set(errorMessage(error));
      },
    });
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
