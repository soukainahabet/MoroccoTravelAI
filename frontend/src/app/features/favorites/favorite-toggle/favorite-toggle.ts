import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';

import { Favorite } from '../../../core/api/favorite';
import { TargetRef } from '../../../core/api/target';
import { AuthService } from '../../../core/auth/auth.service';
import { errorMessage } from '../../../core/http/api-error';
import { FavoriteService } from '../data-access/favorite.service';

type ToggleState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; favorite: Favorite | null };

const HEART = 'M10 17.5 8.8 16.4C4.6 12.6 2 10.2 2 7.2 2 4.8 3.9 3 6.2 3c1.4 0 2.8.7 3.8 1.7C11 3.7 12.4 3 13.8 3 16.1 3 18 4.8 18 7.2c0 3-2.6 5.4-6.8 9.2L10 17.5z';

/**
 * "Ajouter aux favoris / Retirer des favoris" button of a destination or listing page. Signed-in users only
 * (renders nothing for a visitor). A target already in the favourites (409) is shown as such.
 */
@Component({
  selector: 'mt-favorite-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': "auth.isAuthenticated() ? 'block' : 'hidden'" },
  template: `
    @if (auth.isAuthenticated()) {
      @let s = state();
      @switch (s.status) {
        @case ('loading') {
          <button type="button" class="btn w-full justify-center border border-sand-300 bg-white text-ink-muted" disabled aria-busy="true">
            <svg aria-hidden="true" viewBox="0 0 20 20" class="size-5" fill="none" stroke="currentColor" stroke-width="1.6"><path [attr.d]="heart" /></svg>
            Favoris…
          </button>
        }
        @case ('error') {
          <button type="button" class="btn w-full justify-center border border-sand-300 bg-white text-ink" (click)="load()">
            Réessayer de charger vos favoris
          </button>
          <p role="alert" class="mt-2 text-sm text-terracotta-800">{{ s.message }}</p>
        }
        @case ('ready') {
          <button
            type="button"
            class="btn w-full justify-center border"
            [class]="s.favorite ? 'border-terracotta-600 bg-terracotta-50 text-terracotta-800 hover:bg-terracotta-100' : 'border-sand-300 bg-white text-ink hover:bg-sand-100'"
            [disabled]="busy()"
            [attr.aria-label]="(s.favorite ? 'Retirer « ' : 'Ajouter « ') + name() + (s.favorite ? ' » des favoris' : ' » aux favoris')"
            (click)="toggle()"
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" class="size-5" [attr.fill]="s.favorite ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.6">
              <path [attr.d]="heart" />
            </svg>
            {{ busy() ? 'Enregistrement…' : s.favorite ? 'Dans vos favoris · Retirer' : 'Ajouter aux favoris' }}
          </button>
        }
      }
      <p aria-live="polite" class="mt-2 text-sm text-ink-muted empty:hidden">{{ notice() }}</p>
    }
  `,
})
export class FavoriteToggle {
  readonly kind = input.required<TargetRef['kind']>();
  readonly targetId = input.required<number>();
  /** Name of the destination or listing, for the accessible label. */
  readonly name = input.required<string>();

  protected readonly auth = inject(AuthService);
  private readonly favorites = inject(FavoriteService);

  private readonly target = computed<TargetRef>(() => ({ kind: this.kind(), id: this.targetId() }));
  protected readonly state = signal<ToggleState>({ status: 'loading' });
  protected readonly busy = signal(false);
  protected readonly notice = signal('');
  protected readonly heart = HEART;
  private pending?: Subscription;

  constructor() {
    effect(() => {
      const signedIn = this.auth.isAuthenticated();
      this.target();
      untracked(() => (signedIn ? this.load() : this.pending?.unsubscribe()));
    });
  }

  load(): void {
    this.pending?.unsubscribe();
    this.state.set({ status: 'loading' });
    this.notice.set('');
    this.pending = this.favorites.findFor(this.target()).subscribe({
      next: (favorite) => this.state.set({ status: 'ready', favorite }),
      error: (error: unknown) => this.state.set({ status: 'error', message: errorMessage(error) }),
    });
  }

  protected toggle(): void {
    const s = this.state();
    if (s.status !== 'ready' || this.busy()) return;
    this.busy.set(true);
    this.notice.set('');
    if (s.favorite) {
      this.favorites.remove(s.favorite.id).subscribe({
        next: () => this.done(null, 'Retiré de vos favoris.'),
        error: (error: unknown) =>
          isStatus(error, 404) ? this.done(null, 'Retiré de vos favoris.') : this.failed(error),
      });
    } else {
      this.favorites.add(this.target()).subscribe({
        next: (favorite) => this.done(favorite, 'Ajouté à vos favoris.'),
        error: (error: unknown) => {
          if (!isStatus(error, 409)) {
            this.failed(error);
            return;
          }
          // Already a favourite (added in another tab…): find it so that it can be removed.
          this.favorites.findFor(this.target()).subscribe({
            next: (favorite) => this.done(favorite, 'Cet élément est déjà dans vos favoris.'),
            error: (reloadError: unknown) => this.failed(reloadError),
          });
        },
      });
    }
  }

  private done(favorite: Favorite | null, notice: string): void {
    this.busy.set(false);
    this.state.set({ status: 'ready', favorite });
    this.notice.set(notice);
  }

  private failed(error: unknown): void {
    this.busy.set(false);
    this.notice.set(errorMessage(error));
  }
}

function isStatus(error: unknown, status: number): boolean {
  return error instanceof HttpErrorResponse && error.status === status;
}
