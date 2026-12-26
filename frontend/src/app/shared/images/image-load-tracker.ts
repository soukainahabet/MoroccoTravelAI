import { signal } from '@angular/core';

/**
 * Load outcome of the images of a component, by stored image URL (the URL saved in the database, before any
 * resizing): `isLoaded` tells whether the photo is displayed (its credit may be shown), `isFailed` whether it was given
 * up after its new attempts (the placeholder replaces it). Works for a single image or for a list.
 */
export class ImageLoadTracker {
  private readonly loaded = signal<ReadonlySet<string>>(new Set());
  private readonly failed = signal<ReadonlySet<string>>(new Set());

  isLoaded(url: string | null | undefined): boolean {
    return !!url && this.loaded().has(url);
  }

  isFailed(url: string | null | undefined): boolean {
    return !!url && this.failed().has(url);
  }

  markLoaded(url: string): void {
    if (!this.loaded().has(url)) {
      this.loaded.update((urls) => new Set(urls).add(url));
    }
  }

  markFailed(url: string): void {
    if (!this.failed().has(url)) {
      this.failed.update((urls) => new Set(urls).add(url));
    }
    if (this.loaded().has(url)) {
      this.loaded.update((urls) => {
        const next = new Set(urls);
        next.delete(url);
        return next;
      });
    }
  }
}
