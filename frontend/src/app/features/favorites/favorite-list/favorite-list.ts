import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { combineLatest, switchMap } from 'rxjs';

import { Favorite } from '../../../core/api/favorite';
import { PageResponse } from '../../../core/api/page';
import { TARGET_TYPE_LABELS, targetLink } from '../../../core/api/target';
import { errorMessage } from '../../../core/http/api-error';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { formatAmount } from '../../catalog/shared/catalog-format';
import { PhotoCreditLine } from '../../destinations/photo-credit/photo-credit';
import { CARD_IMAGE_WIDTH } from '../../../shared/images/image-url';
import { RetryImage } from '../../../shared/images/retry-image';
import { ZelligePlaceholder } from '../../../shared/images/zellige-placeholder';
import { PhotoDisplay } from '../../destinations/photo-credit/photo-display';
import { FavoriteService } from '../data-access/favorite.service';

export const PAGE_SIZE = 12;

/** `/favorites`: the user's favourite destinations and listings, newest first, with removal. */
@Component({
  selector: 'mt-favorite-list',
  imports: [RouterLink, Pagination, PhotoCreditLine, RetryImage, ZelligePlaceholder],
  templateUrl: './favorite-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class FavoriteList {
  /** `?page=` (1-based), bound by the router. */
  readonly page = input<string>();

  private readonly favorites = inject(FavoriteService);
  private readonly router = inject(Router);
  private readonly reload = signal(0);

  protected readonly pageIndex = computed(() => {
    const raw = this.page();
    return raw && /^[1-9]\d{0,5}$/.test(raw) ? Number(raw) - 1 : 0;
  });

  protected readonly state = toSignal(
    combineLatest([toObservable(this.pageIndex), toObservable(this.reload)]).pipe(
      switchMap(([page]) => toLoadState(this.favorites.list({ page, size: PAGE_SIZE, sort: 'createdAt,desc' }))),
    ),
    { initialValue: LOADING as LoadState<PageResponse<Favorite>> },
  );

  /** Favourite being removed; the outcome of the last removal (announced). */
  protected readonly removing = signal<number | null>(null);
  protected readonly notice = signal<{ tone: 'success' | 'error'; text: string } | null>(null);

  protected readonly typeLabels = TARGET_TYPE_LABELS;
  protected readonly targetLink = targetLink;
  /** Photos (500 px, new attempts before the zellige); credit only once displayed. */
  protected readonly photo = new PhotoDisplay(CARD_IMAGE_WIDTH);
  /** Credit of a displayed reused photo (none for an unknown URL or the fallback). */

  constructor() {
    effect(() => {
      const s = this.state();
      if (s.status === 'success' && s.value.content.length === 0 && s.value.number > 0 && s.value.totalPages > 0) {
        const last = s.value.totalPages;
        void this.router.navigate([], { queryParams: { page: last > 1 ? last : null }, replaceUrl: true });
      }
    });
  }

  protected price(favorite: Favorite): string | null {
    const amount = formatAmount(favorite.target.price);
    if (!amount) return null;
    return favorite.target.priceUnit === 'PER_NIGHT' ? `dès ${amount} / nuit` : `dès ${amount}`;
  }

  protected remove(favorite: Favorite): void {
    this.removing.set(favorite.id);
    this.notice.set(null);
    this.favorites.remove(favorite.id).subscribe({
      next: () => this.removed(favorite),
      error: (error: unknown) => {
        // Already removed elsewhere (404): same outcome.
        if ((error as { status?: number }).status === 404) {
          this.removed(favorite);
          return;
        }
        this.removing.set(null);
        this.notice.set({ tone: 'error', text: `« ${favorite.target.name} » n’a pas pu être retiré : ${errorMessage(error)}` });
      },
    });
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }

  private removed(favorite: Favorite): void {
    this.removing.set(null);
    this.notice.set({ tone: 'success', text: `« ${favorite.target.name} » a été retiré de vos favoris.` });
    this.reload.update((n) => n + 1);
  }
}
