import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { LANDMARK_IMAGE_MAX_BYTES, LANDMARK_IMAGE_TYPES, LandmarkRecognition } from '../../../core/api/vision';
import { errorMessage } from '../../../core/http/api-error';
import { LandmarkService } from '../data-access/landmark.service';

type RecognitionState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; result: LandmarkRecognition };

/** Client-side check (the server checks again, from the file's real signature): type and size. */
export function imageProblem(file: File): string | null {
  if (!LANDMARK_IMAGE_TYPES.includes(file.type)) {
    return 'Format non pris en charge : choisissez une photo JPEG, PNG ou WebP.';
  }
  if (file.size > LANDMARK_IMAGE_MAX_BYTES) {
    return 'Photo trop volumineuse : 5 Mo au plus.';
  }
  if (file.size === 0) {
    return 'Ce fichier est vide : choisissez une autre photo.';
  }
  return null;
}

/**
 * `/landmarks`: the traveller picks a photo (preview), sends it, and gets the landmark identified by the AI, with a
 * link to its catalog page when the server matched one. The photo is only kept in memory, for the preview.
 */
@Component({
  selector: 'mt-landmark-page',
  imports: [RouterLink],
  templateUrl: './landmark-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class LandmarkPage {
  private readonly landmarks = inject(LandmarkService);

  protected readonly accept = LANDMARK_IMAGE_TYPES.join(',');
  protected readonly file = signal<File | null>(null);
  protected readonly previewUrl = signal<string | null>(null);
  protected readonly fileError = signal<string | null>(null);
  protected readonly state = signal<RecognitionState>({ status: 'idle' });
  protected readonly busy = computed(() => this.state().status === 'loading');
  protected readonly confidencePercent = computed(() => {
    const s = this.state();
    return s.status === 'success' ? Math.round(s.result.confidence * 100) : 0;
  });

  private request: Subscription | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.request?.unsubscribe();
      this.revokePreview();
    });
  }

  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const selected = input.files?.item(0) ?? null;
    this.select(selected);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    if (this.busy()) return;
    this.select(event.dataTransfer?.files.item(0) ?? null);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  /** Keeps the chosen photo (and its preview) if it is acceptable; clears any previous result. */
  select(selected: File | null): void {
    this.request?.unsubscribe();
    this.state.set({ status: 'idle' });
    this.revokePreview();
    this.file.set(null);
    this.fileError.set(null);
    if (!selected) return;
    const problem = imageProblem(selected);
    if (problem) {
      this.fileError.set(problem);
      return;
    }
    this.file.set(selected);
    if (typeof URL.createObjectURL === 'function') {
      this.previewUrl.set(URL.createObjectURL(selected));
    }
  }

  protected analyze(): void {
    const image = this.file();
    if (!image || this.busy()) return;
    this.state.set({ status: 'loading' });
    this.request = this.landmarks.recognize(image).subscribe({
      next: (result) => this.state.set({ status: 'success', result }),
      error: (error: unknown) => this.state.set({ status: 'error', message: errorMessage(error) }),
    });
  }

  protected reset(input: HTMLInputElement): void {
    input.value = '';
    this.select(null);
  }

  private revokePreview(): void {
    const url = this.previewUrl();
    if (url && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
    this.previewUrl.set(null);
  }
}
