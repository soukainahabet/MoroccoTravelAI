import { DestroyRef, Directive, effect, ElementRef, inject, input, output, signal, untracked } from '@angular/core';

/** Waits before the first and the second new attempt: three attempts in all, then the image is given up. */
export const IMAGE_RETRY_DELAYS_MS: readonly number[] = [2000, 8000];

export type ImageLoadState = 'loading' | 'loaded' | 'retrying' | 'failed';

/**
 * Loads an image with two new attempts after a temporary failure (e.g. HTTP 429 from Wikimedia while a thumbnail is
 * being generated): first attempt, new attempt after 2 s, another after 8 s. When the displayed URL is a resized
 * variant, a single last attempt is then made on the original URL (`[mtRetryImageFallback]`, the stored one, usually
 * already cached): four requests at most. Only then `imageFailed` is emitted so that the host shows its placeholder.
 * `imageLoaded` tells when the photo is really displayed, whichever URL succeeded (its credit can then be shown).
 *
 * The URL is given through the directive itself (`[mtRetryImage]="url"`, not `[src]`): it sets `src`, and sets it
 * again for each new attempt. The state is exposed as `data-image-state` (styles.css hides the image until it is
 * loaded, so that neither a broken image nor its alternative text shows during the waits). A new URL starts over;
 * the pending timer is cleared on destruction; events received while waiting or after giving up are ignored.
 */
@Directive({
  selector: 'img[mtRetryImage]',
  host: {
    '(load)': 'onLoad()',
    '(error)': 'onError()',
    '[attr.data-image-state]': 'state()',
  },
})
export class RetryImage {
  /** URL to display (already resized if needed). */
  readonly url = input.required<string>({ alias: 'mtRetryImage' });
  /**
   * Original URL tried once after the three failures of `url` (no new attempt on it); ignored when missing or equal
   * to `url`.
   */
  readonly fallbackUrl = input<string | null | undefined>(null, { alias: 'mtRetryImageFallback' });
  readonly imageLoaded = output<void>();
  readonly imageFailed = output<void>();

  readonly state = signal<ImageLoadState>('loading');

  private readonly img = inject<ElementRef<HTMLImageElement>>(ElementRef).nativeElement;
  private failures = 0;
  private onFallback = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const url = this.url();
      this.fallbackUrl();
      untracked(() => this.start(url));
    });
    inject(DestroyRef).onDestroy(() => this.clearTimer());
  }

  protected onLoad(): void {
    if (this.state() !== 'loading') {
      return;
    }
    this.state.set('loaded');
    this.imageLoaded.emit();
  }

  protected onError(): void {
    if (this.state() !== 'loading') {
      return;
    }
    if (this.failures >= IMAGE_RETRY_DELAYS_MS.length) {
      const fallback = this.fallbackUrl();
      if (!this.onFallback && fallback && fallback !== this.url()) {
        this.onFallback = true;
        this.load(fallback);
        return;
      }
      this.state.set('failed');
      this.imageFailed.emit();
      return;
    }
    const delay = IMAGE_RETRY_DELAYS_MS[this.failures++];
    this.state.set('retrying');
    this.timer = setTimeout(() => {
      this.timer = null;
      this.load();
    }, delay);
  }

  private start(url: string): void {
    this.clearTimer();
    this.failures = 0;
    this.onFallback = false;
    this.load(url);
  }

  /** Sets `src` again: the browser makes a new request (a failed image is never reused from its cache). */
  private load(url = this.url()): void {
    this.state.set('loading');
    this.img.removeAttribute('src');
    this.img.setAttribute('src', url);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
