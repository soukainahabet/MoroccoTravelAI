import { booleanAttribute, ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Decorative zellige pattern shown instead of a photo: no image URL, an invalid one, or an image given up after its
 * new attempts. Size and position come from the host's classes; `ornament` adds the central star of the cards.
 */
@Component({
  selector: 'mt-zellige-placeholder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    class: 'image-fallback bg-zellige',
    '[class.flex]': 'ornament()',
    '[class.items-center]': 'ornament()',
    '[class.justify-center]': 'ornament()',
  },
  template: `
    @if (ornament()) {
      <svg viewBox="0 0 32 32" class="size-14 opacity-80">
        <rect x="7" y="7" width="18" height="18" rx="1.5" class="fill-terracotta-500" />
        <rect x="7" y="7" width="18" height="18" rx="1.5" transform="rotate(45 16 16)" class="fill-terracotta-500" />
        <circle cx="16" cy="16" r="5" class="fill-cedar-800" />
      </svg>
    }
  `,
})
export class ZelligePlaceholder {
  readonly ornament = input(false, { transform: booleanAttribute });
}
