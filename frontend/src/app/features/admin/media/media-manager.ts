import { ChangeDetectionStrategy, Component, effect, ElementRef, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { MediaRequest, MediaTarget } from '../../../core/api/admin';
import { Media } from '../../../core/api/media';
import { errorMessage } from '../../../core/http/api-error';
import { AdminMediaService } from '../data-access/admin-media.service';
import { AdminAlert, Notice } from '../shared/admin-alert';
import {
  applyFieldErrors,
  FIELD_CLASS,
  fieldError,
  focusFirstInvalid,
  HTTP_URL,
  integer,
  numberOrNull,
  requiredText,
  textOrNull,
} from '../shared/admin-form';
import { ConfirmDialog } from '../shared/confirm-dialog';

/** Maximum number of media per destination or listing (backend rule). */
export const MAX_MEDIA = 50;

/** Photos and videos (URLs) of a destination or a listing: list, add, edit and delete. */
@Component({
  selector: 'mt-media-manager',
  imports: [ReactiveFormsModule, ConfirmDialog, AdminAlert],
  templateUrl: './media-manager.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MediaManager {
  readonly target = input.required<MediaTarget>();

  private readonly media = inject(AdminMediaService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly fieldClass = FIELD_CLASS;
  protected readonly max = MAX_MEDIA;
  protected readonly items = signal<Media[]>([]);
  protected readonly loadState = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly loadError = signal('');
  protected readonly notice = signal<Notice | null>(null);
  /** Media being edited (null: the form adds a new one). */
  protected readonly editing = signal<Media | null>(null);
  protected readonly submitting = signal(false);
  protected readonly pendingDelete = signal<Media | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    mediaType: ['IMAGE' as 'IMAGE' | 'VIDEO', Validators.required],
    url: ['', [...requiredText, Validators.pattern(HTTP_URL), Validators.maxLength(500)]],
    caption: ['', Validators.maxLength(255)],
    position: [null as number | null, [Validators.min(0), Validators.max(999), integer]],
  });
  protected readonly error = fieldError;

  constructor() {
    effect(() => {
      this.target();
      this.load();
    });
  }

  protected load(): void {
    this.loadState.set('loading');
    this.media.list(this.target()).subscribe({
      next: (items) => {
        this.items.set([...items].sort((a, b) => a.position - b.position));
        this.loadState.set('ready');
      },
      error: (error: unknown) => {
        this.loadError.set(errorMessage(error));
        this.loadState.set('error');
      },
    });
  }

  protected edit(item: Media): void {
    this.editing.set(item);
    this.form.reset({ mediaType: item.mediaType, url: item.url, caption: item.caption ?? '', position: item.position });
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('#media-url')?.focus());
  }

  protected cancelEdit(): void {
    this.editing.set(null);
    this.form.reset({ mediaType: 'IMAGE', url: '', caption: '', position: null });
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => focusFirstInvalid(this.host.nativeElement));
      return;
    }
    const value = this.form.getRawValue();
    const request: MediaRequest = {
      mediaType: value.mediaType,
      url: value.url.trim(),
      caption: textOrNull(value.caption),
      position: numberOrNull(value.position),
    };
    const editing = this.editing();
    const call = editing ? this.media.update(editing.id, request) : this.media.add(this.target(), request);
    this.submitting.set(true);
    this.notice.set(null);
    call.subscribe({
      next: () => {
        this.submitting.set(false);
        this.notice.set({ kind: 'success', message: editing ? 'Le média a été modifié.' : 'Le média a été ajouté.' });
        this.cancelEdit();
        this.load();
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        const unmatched = applyFieldErrors(this.form, error);
        if (unmatched === null || unmatched.length > 0) {
          this.notice.set({ kind: 'error', message: unmatched?.join(' ') || errorMessage(error) });
        }
      },
    });
  }

  protected askDelete(item: Media): void {
    this.deleteError.set(null);
    this.pendingDelete.set(item);
  }

  protected confirmDelete(): void {
    const item = this.pendingDelete();
    if (!item) return;
    this.deleting.set(true);
    this.media.delete(item.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.pendingDelete.set(null);
        if (this.editing()?.id === item.id) {
          this.cancelEdit();
        }
        this.notice.set({ kind: 'success', message: 'Le média a été supprimé.' });
        this.load();
      },
      error: (error: unknown) => {
        this.deleting.set(false);
        this.deleteError.set(errorMessage(error));
      },
    });
  }
}
