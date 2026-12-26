import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Two-column frame of the authentication pages: Moroccan panel (large screens) and the form card. */
@Component({
  selector: 'mt-auth-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="container-page grid gap-10 py-12 lg:grid-cols-2 lg:items-stretch lg:py-16">
      <aside aria-hidden="true" class="bg-zellige relative hidden overflow-hidden rounded-card bg-cedar-900 p-10 text-sand-50 lg:flex lg:flex-col lg:justify-end">
        <div class="absolute inset-0 bg-linear-to-t from-cedar-950/90 via-cedar-950/40 to-transparent"></div>
        <div class="relative">
          <p class="text-xs font-semibold tracking-[0.2em] text-sand-300 uppercase">MoroccoTravelAI</p>
          <p class="mt-3 font-display text-4xl leading-tight font-semibold">{{ tagline() }}</p>
        </div>
      </aside>
      <section [attr.aria-labelledby]="titleId()" class="animate-fade-up rounded-card bg-white p-6 shadow-card sm:p-10">
        <h1 [id]="titleId()" class="text-4xl font-semibold">{{ heading() }}</h1>
        <p class="mt-3 text-ink-muted">{{ intro() }}</p>
        <ng-content />
      </section>
    </div>
  `,
})
export class AuthLayout {
  readonly heading = input.required<string>();
  readonly intro = input.required<string>();
  readonly tagline = input.required<string>();
  readonly titleId = input('auth-title');
}
