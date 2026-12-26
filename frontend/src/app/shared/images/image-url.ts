/** Only absolute http(s) URLs are displayed; anything else gets the fallback visual. */
export function displayableImageUrl(url: string | null): string | null {
  if (!url?.trim()) {
    return null;
  }
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

/** Width of the photos of cards, thumbnails, lists and the map panel. */
export const CARD_IMAGE_WIDTH = 500;
/** Width of the photos of detail pages (hero) and of the first, large photo of a gallery. */
export const DETAIL_IMAGE_WIDTH = 1280;

/** A Wikimedia Commons thumbnail: `…/commons/thumb/<a>/<ab>/<file>/<width>px-<file>`. */
const WIKIMEDIA_THUMBNAIL =
  /^(https:\/\/(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons\/thumb\/[^?#]+\/)(\d+)px-([^/?#]+)$/;

/**
 * URL to display for a stored image URL at the given width: a Wikimedia Commons thumbnail wider than needed is
 * replaced by the same thumbnail at that width (never wider than the stored one, which the original is known to
 * allow). Any other URL, including a Commons original, is returned unchanged. Only the displayed URL changes: the
 * stored URL stays the key of the photo's credit.
 */
export function resizedImageUrl(url: string, width: number): string {
  const thumbnail = WIKIMEDIA_THUMBNAIL.exec(url);
  if (!thumbnail || Number(thumbnail[2]) <= width) {
    return url;
  }
  return `${thumbnail[1]}${width}px-${thumbnail[3]}`;
}
