import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Brand mark (eight-point star) and wordmark. Decorative only: the enclosing link carries the label. */
@Component({
  selector: 'mt-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center gap-2.5' },
  template: `
    <svg aria-hidden="true" viewBox="0 0 32 32" class="size-8 shrink-0">
      <rect x="7" y="7" width="18" height="18" rx="1.5" class="fill-terracotta-600" />
      <rect x="7" y="7" width="18" height="18" rx="1.5" transform="rotate(45 16 16)" class="fill-terracotta-600" />
      <circle cx="16" cy="16" r="5" [class]="tone() === 'light' ? 'fill-cedar-900' : 'fill-sand-50'" />
      <circle cx="16" cy="16" r="2.2" class="fill-cedar-500" />
    </svg>
    <span
      aria-hidden="true"
      class="font-display text-xl font-semibold tracking-tight"
      [class]="tone() === 'light' ? 'text-sand-50' : 'text-ink'"
    >
      MoroccoTravel<span [class]="tone() === 'light' ? 'text-terracotta-300' : 'text-terracotta-600'">AI</span>
    </span>
  `,
})
export class Logo {
  /** `dark` text for light backgrounds, `light` text for dark backgrounds. */
  readonly tone = input<'dark' | 'light'>('dark');
}
