/** Test helpers for the photos loaded by the `RetryImage` directive (not used by the application). */
import { vi } from 'vitest';

import { IMAGE_RETRY_DELAYS_MS } from './retry-image';

/** Images of `root` still waiting for their response. */
export function pendingImages(root: ParentNode): HTMLImageElement[] {
  return Array.from(root.querySelectorAll<HTMLImageElement>('img[data-image-state="loading"]'));
}

/** Simulates a successful response for the given images, or for every pending image of `root`. */
export function loadImages(target: ParentNode | readonly HTMLImageElement[]): void {
  const images = Array.isArray(target) ? target : pendingImages(target as ParentNode);
  for (const img of images) {
    img.dispatchEvent(new Event('load'));
  }
}

/**
 * Simulates a definitive failure of an image: the first attempt and both new attempts fail (the waits between them
 * pass on fake timers), then the attempt on the original URL when there is one (an extra error is otherwise
 * ignored). The host then reacts to `imageFailed` at its next change detection.
 */
export function failImage(img: HTMLImageElement): void {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    for (const delay of IMAGE_RETRY_DELAYS_MS) {
      img.dispatchEvent(new Event('error'));
      vi.advanceTimersByTime(delay);
    }
    img.dispatchEvent(new Event('error'));
    img.dispatchEvent(new Event('error'));
  } finally {
    vi.useRealTimers();
  }
}
