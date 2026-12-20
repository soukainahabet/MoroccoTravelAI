import { ChangeDetectionStrategy, Component, ElementRef, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { Footer } from '../footer/footer';
import { Header } from '../header/header';

/** Main public layout: skip link, header, routed content and footer. */
@Component({
  selector: 'mt-shell',
  imports: [RouterOutlet, Header, Footer],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      href="#main-content"
      class="fixed top-3 left-3 z-50 -translate-y-[200%] rounded-control bg-terracotta-600 px-4 py-3 font-semibold text-white transition-transform focus:translate-y-0 focus:shadow-elevated"
      (click)="skipToContent($event)"
    >
      Aller au contenu principal
    </a>
    <div class="flex min-h-dvh flex-col">
      <mt-header />
      <main #main id="main-content" tabindex="-1" class="flex-1 focus:outline-none">
        <router-outlet />
      </main>
      <mt-footer />
    </div>
  `,
})
export class Shell {
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  /** With `<base href="/">`, a bare `#fragment` link would leave the current route: move focus instead. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
