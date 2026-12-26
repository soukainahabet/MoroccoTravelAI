import { ImageLoadTracker } from '../../../shared/images/image-load-tracker';
import { displayableImageUrl, resizedImageUrl } from '../../../shared/images/image-url';
import { PhotoCredit, photoCreditFor } from '../photo-credits';

/**
 * Display rules of the photos of a component (one photo or a list), always keyed by the stored URL — the one saved
 * in the database, never modified:
 * - `url`: the URL to display, or `null` for the zellige placeholder (missing, not http(s), or given up after the
 *   new attempts of the `RetryImage` directive, reported through `failed`);
 * - `src`: the URL actually requested, resized for the view (Wikimedia thumbnails only);
 * - `alt`: description of a known reused photo, empty otherwise (decorative);
 * - `credit`: author, licence and source of a known reused photo, only once it is displayed (reported through
 *   `loaded`): no credit for a photo that is still loading, waiting for a new attempt or given up.
 */
export class PhotoDisplay {
  private readonly tracker = new ImageLoadTracker();

  constructor(private readonly width: number) {}

  url(stored: string | null | undefined): string | null {
    const url = displayableImageUrl(stored ?? null);
    return url !== null && !this.tracker.isFailed(url) ? url : null;
  }

  src(url: string, width = this.width): string {
    return resizedImageUrl(url, width);
  }

  alt(url: string | null): string {
    return photoCreditFor(url)?.description ?? '';
  }

  credit(url: string | null): PhotoCredit | null {
    return url !== null && this.tracker.isLoaded(url) ? photoCreditFor(url) : null;
  }

  loaded(url: string): void {
    this.tracker.markLoaded(url);
  }

  failed(url: string): void {
    this.tracker.markFailed(url);
  }
}
