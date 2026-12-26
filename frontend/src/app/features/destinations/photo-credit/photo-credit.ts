import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { PhotoCredit } from '../photo-credits';

/**
 * Attribution line of a reused photo, as its free licence requires: author linking to the source page (Wikimedia
 * Commons or Flickr), licence linking to its text. Both open in a new tab. A representative photo (not the place
 * itself) is announced as such. Positioning and colours come from the host.
 */
@Component({
  selector: 'mt-photo-credit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="truncate">
      {{ credit().representative ? 'Photo d’illustration :' : 'Photo :' }}
      <a
        [href]="credit().sourceUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="rounded underline-offset-2 hover:underline"
        >{{ credit().author }}<span class="sr-only"> (source sur {{ site() }}, nouvel onglet)</span></a
      >
      <span aria-hidden="true"> · </span>
      <a
        [href]="credit().licenseUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="rounded underline-offset-2 hover:underline"
        >{{ credit().license }}<span class="sr-only"> (texte de la licence, nouvel onglet)</span></a
      >
    </p>
  `,
})
export class PhotoCreditLine {
  readonly credit = input.required<PhotoCredit>();

  /** Name of the site hosting the source page, read by screen readers. */
  protected readonly site = computed(() =>
    this.credit().sourceUrl.startsWith('https://www.flickr.com/') ? 'Flickr' : 'Wikimedia Commons',
  );
}
