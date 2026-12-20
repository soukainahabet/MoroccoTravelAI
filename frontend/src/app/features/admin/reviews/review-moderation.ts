import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { combineLatest, switchMap } from 'rxjs';

import { isReviewStatus, REVIEW_STATUS_LABELS, ReviewStatus } from '../../../core/api/admin';
import { PageResponse } from '../../../core/api/page';
import { Review } from '../../../core/api/review';
import { errorMessage } from '../../../core/http/api-error';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { AdminReviewService } from '../data-access/admin-review.service';
import { AdminAlert, Notice } from '../shared/admin-alert';
import { pageIndex } from '../shared/admin-form';
import { formatInstant, stars, TARGET_TYPE_LABELS } from '../shared/admin-format';
import { ConfirmDialog } from '../shared/confirm-dialog';

const PAGE_SIZE = 10;

/** `/admin/reviews`: every review, newest first; hide, show again or delete. */
@Component({
  selector: 'mt-review-moderation',
  imports: [Pagination, ConfirmDialog, AdminAlert],
  templateUrl: './review-moderation.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ReviewModeration {
  readonly page = input<string>();
  readonly status = input<string>();

  private readonly reviews = inject(AdminReviewService);
  private readonly router = inject(Router);
  private readonly reload = signal(0);

  protected readonly statusFilter = computed(() => (isReviewStatus(this.status()) ? (this.status() as ReviewStatus) : undefined));
  private readonly pageIdx = computed(() => pageIndex(this.page()));
  protected readonly filters: { value: ReviewStatus | undefined; label: string }[] = [
    { value: undefined, label: 'Tous' },
    { value: 'VISIBLE', label: 'Visibles' },
    { value: 'HIDDEN', label: 'Masqués' },
  ];
  protected readonly statusLabels = REVIEW_STATUS_LABELS;
  protected readonly targetLabels = TARGET_TYPE_LABELS;
  protected readonly stars = stars;
  protected readonly date = formatInstant;

  protected readonly state = toSignal(
    combineLatest([toObservable(this.statusFilter), toObservable(this.pageIdx), toObservable(this.reload)]).pipe(
      switchMap(([status, page]) => toLoadState(this.reviews.list(status, { page, size: PAGE_SIZE, sort: 'createdAt,desc' }))),
    ),
    { initialValue: LOADING as LoadState<PageResponse<Review>> },
  );

  protected readonly notice = signal<Notice | null>(null);
  protected readonly updating = signal<number | null>(null);
  protected readonly pendingDelete = signal<Review | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  protected filter(status: ReviewStatus | undefined): void {
    void this.router.navigate([], { queryParams: { status: status ?? null, page: null } });
  }

  protected toggle(review: Review): void {
    const next: ReviewStatus = review.status === 'VISIBLE' ? 'HIDDEN' : 'VISIBLE';
    this.updating.set(review.id);
    this.notice.set(null);
    this.reviews.updateStatus(review.id, next).subscribe({
      next: () => {
        this.updating.set(null);
        this.notice.set({
          kind: 'success',
          message: next === 'HIDDEN' ? `L’avis de ${review.authorName} est masqué ; son auteur a été notifié.` : `L’avis de ${review.authorName} est de nouveau visible.`,
        });
        this.retry();
      },
      error: (error: unknown) => {
        this.updating.set(null);
        this.notice.set({ kind: 'error', message: errorMessage(error) });
      },
    });
  }

  protected askDelete(review: Review): void {
    this.deleteError.set(null);
    this.pendingDelete.set(review);
  }

  protected confirmDelete(): void {
    const review = this.pendingDelete();
    if (!review) return;
    this.deleting.set(true);
    this.reviews.delete(review.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.pendingDelete.set(null);
        this.notice.set({ kind: 'success', message: `L’avis de ${review.authorName} a été supprimé.` });
        this.retry();
      },
      error: (error: unknown) => {
        this.deleting.set(false);
        this.deleteError.set(errorMessage(error));
      },
    });
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
