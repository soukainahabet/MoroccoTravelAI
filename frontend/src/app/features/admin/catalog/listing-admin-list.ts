import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, of, switchMap } from 'rxjs';

import {
  AdminListingQuery,
  isListingStatus,
  isListingType,
  LISTING_STATUS_LABELS,
  LISTING_TYPE_LABELS,
  LISTING_TYPES,
  ListingSummary,
} from '../../../core/api/admin';
import { ListingStatus } from '../../../core/api/listing';
import { PageResponse } from '../../../core/api/page';
import { errorMessage } from '../../../core/http/api-error';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { AdminCatalogService, LISTING_RESOURCES } from '../data-access/admin-catalog.service';
import { AdminDestinationService } from '../data-access/admin-destination.service';
import { AdminAlert, Notice } from '../shared/admin-alert';
import { FILTER_CLASS, pageIndex, parseId } from '../shared/admin-form';
import { ConfirmDialog } from '../shared/confirm-dialog';

const PAGE_SIZE = 20;

/** `/admin/catalog`: every listing (all types and statuses) with filters, publication and deletion. */
@Component({
  selector: 'mt-listing-admin-list',
  imports: [RouterLink, Pagination, ConfirmDialog, AdminAlert],
  templateUrl: './listing-admin-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ListingAdminList {
  /** Query params bound by the router. */
  readonly page = input<string>();
  readonly type = input<string>();
  readonly status = input<string>();
  readonly destinationId = input<string>();

  private readonly catalog = inject(AdminCatalogService);
  private readonly router = inject(Router);
  private readonly reload = signal(0);

  protected readonly types = LISTING_TYPES;
  protected readonly typeLabels = LISTING_TYPE_LABELS;
  protected readonly statusLabels = LISTING_STATUS_LABELS;
  protected readonly resources = LISTING_RESOURCES;
  protected readonly filterClass = FILTER_CLASS;

  /** Destinations of the filter; an empty list when they cannot be read (the filter is then hidden). */
  protected readonly destinationOptions = toSignal(
    inject(AdminDestinationService).options().pipe(catchError(() => of([]))),
    { initialValue: null },
  );

  protected readonly query = computed<AdminListingQuery>(() => ({
    type: isListingType(this.type()) ? (this.type() as AdminListingQuery['type']) : undefined,
    status: isListingStatus(this.status()) ? (this.status() as ListingStatus) : undefined,
    destinationId: parseId(this.destinationId()) ?? undefined,
  }));
  protected readonly filtered = computed(() => Object.values(this.query()).some((v) => v !== undefined));
  private readonly pageIdx = computed(() => pageIndex(this.page()));

  protected readonly state = toSignal(
    combineLatest([toObservable(this.query), toObservable(this.pageIdx), toObservable(this.reload)]).pipe(
      switchMap(([query, page]) => toLoadState(this.catalog.list(query, { page, size: PAGE_SIZE, sort: 'name,asc' }))),
    ),
    { initialValue: LOADING as LoadState<PageResponse<ListingSummary>> },
  );

  protected readonly notice = signal<Notice | null>(null);
  /** Listing whose status is being changed. */
  protected readonly updating = signal<number | null>(null);
  protected readonly pendingDelete = signal<ListingSummary | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  protected filter(name: 'type' | 'status' | 'destinationId', value: string): void {
    void this.router.navigate([], { queryParams: { [name]: value || null, page: null }, queryParamsHandling: 'merge' });
  }

  protected clearFilters(): void {
    void this.router.navigate([], { queryParams: {} });
  }

  protected toggleStatus(listing: ListingSummary): void {
    const next: ListingStatus = listing.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    this.updating.set(listing.id);
    this.notice.set(null);
    this.catalog.updateStatus(listing.id, next).subscribe({
      next: () => {
        this.updating.set(null);
        this.notice.set({
          kind: 'success',
          message: `« ${listing.name} » est maintenant ${next === 'ACTIVE' ? 'publié' : 'désactivé'}.`,
        });
        this.retry();
      },
      error: (error: unknown) => {
        this.updating.set(null);
        this.notice.set({ kind: 'error', message: errorMessage(error) });
      },
    });
  }

  protected askDelete(listing: ListingSummary): void {
    this.deleteError.set(null);
    this.pendingDelete.set(listing);
  }

  protected confirmDelete(): void {
    const listing = this.pendingDelete();
    if (!listing) return;
    this.deleting.set(true);
    this.catalog.delete(listing.type, listing.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.pendingDelete.set(null);
        this.notice.set({ kind: 'success', message: `« ${listing.name} » a été supprimé.` });
        this.retry();
      },
      error: (error: unknown) => {
        this.deleting.set(false);
        // 422: reservation requests exist, deactivate instead.
        this.deleteError.set(errorMessage(error));
      },
    });
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
