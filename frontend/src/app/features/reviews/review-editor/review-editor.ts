import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, output, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { Review } from '../../../core/api/review';
import { REVIEW_COMMENT_MAX_LENGTH } from '../../../core/api/review-request';
import { TargetRef } from '../../../core/api/target';
import { AuthService } from '../../../core/auth/auth.service';
import { LoginReason } from '../../../core/auth/return-url';
import { errorMessage } from '../../../core/http/api-error';
import { applyServerErrors, focusFirstInvalid } from '../../auth/ui/form-errors';
import { formatLongDate } from '../../destinations/destination-detail/detail-format';
import { SentimentBadge } from '../../../shared/components/sentiment-badge/sentiment-badge';
import { ReviewService } from '../data-access/review.service';

type EditorState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; review: Review | null };

const STAR_PATH = 'M10 1.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L10 14.9l-5.3 2.7 1-5.8L1.5 7.7l5.9-.9z';

export const RATING_LABELS: Readonly<Record<number, string>> = {
  1: 'Décevant',
  2: 'Moyen',
  3: 'Bien',
  4: 'Très bien',
  5: 'Excellent',
};

/**
 * "Mon avis" block of a destination or listing page: a visitor is invited to sign in; a signed-in user writes
 * their review (one per target), then can edit or delete it (a review hidden by moderation can be edited but
 * not deleted). Emits `changed` after each change so that the page refreshes its rating and reviews.
 */
@Component({
  selector: 'mt-review-editor',
  imports: [ReactiveFormsModule, RouterLink, SentimentBadge],
  templateUrl: './review-editor.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class ReviewEditor {
  readonly kind = input.required<TargetRef['kind']>();
  readonly targetId = input.required<number>();
  readonly targetName = input.required<string>();
  readonly changed = output<void>();

  protected readonly auth = inject(AuthService);
  private readonly reviews = inject(ReviewService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly target = computed<TargetRef>(() => ({ kind: this.kind(), id: this.targetId() }));
  protected readonly state = signal<EditorState>({ status: 'loading' });
  /** Form open (creation or edition), delete confirmation open. */
  protected readonly editing = signal(false);
  protected readonly confirmingDelete = signal(false);
  protected readonly busy = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly notice = signal('');
  private pending?: Subscription;

  protected readonly form = inject(NonNullableFormBuilder).group({
    rating: [0, [Validators.required, Validators.min(1), Validators.max(5)]],
    comment: ['', [Validators.maxLength(REVIEW_COMMENT_MAX_LENGTH)]],
  });
  protected readonly submitted = signal(false);

  protected readonly ratings = [1, 2, 3, 4, 5] as const;
  protected readonly ratingLabels = RATING_LABELS;
  protected readonly maxLength = REVIEW_COMMENT_MAX_LENGTH;
  protected readonly starPath = STAR_PATH;
  protected readonly formatDate = formatLongDate;

  constructor() {
    effect(() => {
      const signedIn = this.auth.isAuthenticated();
      this.target();
      untracked(() => (signedIn ? this.load() : this.pending?.unsubscribe()));
    });
  }

  protected loginParams(): { returnUrl: string; reason: LoginReason } {
    return { returnUrl: this.router.url, reason: 'required' };
  }

  load(): void {
    this.pending?.unsubscribe();
    this.state.set({ status: 'loading' });
    this.editing.set(false);
    this.confirmingDelete.set(false);
    this.serverError.set(null);
    this.pending = this.reviews.findMine(this.target()).subscribe({
      next: (review) => this.state.set({ status: 'ready', review }),
      error: (error: unknown) => this.state.set({ status: 'error', message: errorMessage(error) }),
    });
  }

  protected startEditing(): void {
    const s = this.state();
    const review = s.status === 'ready' ? s.review : null;
    this.form.reset({ rating: review?.rating ?? 0, comment: review?.comment ?? '' });
    this.submitted.set(false);
    this.serverError.set(null);
    this.notice.set('');
    this.confirmingDelete.set(false);
    this.editing.set(true);
    setTimeout(() => this.host.nativeElement.querySelector<HTMLInputElement>('input[name="rating"]:checked, input[name="rating"]')?.focus());
  }

  protected cancelEditing(): void {
    this.editing.set(false);
    this.serverError.set(null);
  }

  protected ratingError(): string | null {
    const control = this.form.controls.rating;
    if (!control.invalid || !(this.submitted() || control.touched)) return null;
    return (control.errors?.['server'] as string | undefined) ?? 'Choisissez une note de 1 à 5 étoiles.';
  }

  protected commentError(): string | null {
    const control = this.form.controls.comment;
    if (!control.invalid || !(this.submitted() || control.touched || control.dirty)) return null;
    return (control.errors?.['server'] as string | undefined) ?? `Le commentaire ne doit pas dépasser ${this.maxLength} caractères.`;
  }

  protected submit(): void {
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => focusFirstInvalid(this.host.nativeElement));
      return;
    }
    const s = this.state();
    const existing = s.status === 'ready' ? s.review : null;
    const { rating, comment } = this.form.getRawValue();
    const body = { rating: Number(rating), comment: comment.trim() || null };
    this.busy.set(true);
    this.serverError.set(null);
    const call = existing ? this.reviews.update(existing.id, body) : this.reviews.create(this.target(), body);
    call.subscribe({
      next: (review) => {
        this.busy.set(false);
        this.editing.set(false);
        this.state.set({ status: 'ready', review });
        this.notice.set(existing ? 'Votre avis a été modifié.' : 'Merci ! Votre avis est publié.');
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        if (error instanceof HttpErrorResponse && error.status === 409) {
          // Already reviewed (another tab…): show that review, to be edited.
          this.load();
          this.notice.set('Vous avez déjà publié un avis : vous pouvez le modifier.');
          return;
        }
        if (!applyServerErrors(this.form, error)) {
          this.serverError.set(errorMessage(error));
        }
      },
    });
  }

  protected askDelete(): void {
    this.notice.set('');
    this.serverError.set(null);
    this.confirmingDelete.set(true);
  }

  protected confirmDelete(): void {
    const s = this.state();
    if (s.status !== 'ready' || !s.review) return;
    this.busy.set(true);
    this.reviews.delete(s.review.id).subscribe({
      next: () => this.deleted(),
      error: (error: unknown) => {
        this.busy.set(false);
        this.confirmingDelete.set(false);
        if (error instanceof HttpErrorResponse && error.status === 404) {
          this.deleted();
          return;
        }
        // Hidden by moderation meanwhile (422)…
        this.serverError.set(errorMessage(error));
      },
    });
  }

  private deleted(): void {
    this.busy.set(false);
    this.confirmingDelete.set(false);
    this.state.set({ status: 'ready', review: null });
    this.notice.set('Votre avis a été supprimé.');
    this.changed.emit();
  }
}
