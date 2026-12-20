import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { WeatherIcon as WeatherIconName } from './detail-format';

/** Line weather pictogram (decorative: the condition is always written next to it). */
@Component({
  selector: 'mt-weather-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'inline-block' },
  template: `
    <svg viewBox="0 0 24 24" class="size-full" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      @switch (icon()) {
        @case ('sun') {
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        }
        @case ('partly') {
          <path d="M8 4v1M3.5 6.5l.7.7M2 11h1M12.5 6.5l-.7.7" />
          <path d="M5.3 12.3A4 4 0 1112 9" />
          <path d="M8 20h9a4 4 0 000-8 5 5 0 00-9.6 1.5A3.3 3.3 0 008 20z" />
        }
        @case ('fog') {
          <path d="M6 9.5a5 5 0 019.7-1.6A4 4 0 0118 15H7" />
          <path d="M3 18h14M6 21h12" />
        }
        @case ('drizzle') {
          <path d="M7 15h10a4 4 0 000-8 5 5 0 00-9.6 1.5A3.3 3.3 0 007 15z" />
          <path d="M9 18v1M13 18v1M17 18v1" />
        }
        @case ('rain') {
          <path d="M7 14h10a4 4 0 000-8 5 5 0 00-9.6 1.5A3.3 3.3 0 007 14z" />
          <path d="M9 17l-1 3M13 17l-1 3M17 17l-1 3" />
        }
        @case ('snow') {
          <path d="M7 14h10a4 4 0 000-8 5 5 0 00-9.6 1.5A3.3 3.3 0 007 14z" />
          <path d="M9 18h.01M13 18h.01M17 18h.01M11 21h.01M15 21h.01" />
        }
        @case ('storm') {
          <path d="M7 14h10a4 4 0 000-8 5 5 0 00-9.6 1.5A3.3 3.3 0 007 14z" />
          <path d="M13 15l-3 4h4l-3 4" />
        }
        @default {
          <path d="M7 18h10a5 5 0 000-10 6 6 0 00-11.5 2A4 4 0 007 18z" />
        }
      }
    </svg>
  `,
})
export class WeatherIcon {
  readonly icon = input.required<WeatherIconName>();
}
