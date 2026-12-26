import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/** Sections of the administration, in the sub-navigation. */
export const ADMIN_NAV: readonly { label: string; path: string; exact: boolean }[] = [
  { label: 'Tableau de bord', path: '/admin', exact: true },
  { label: 'Destinations', path: '/admin/destinations', exact: false },
  { label: 'Catalogue', path: '/admin/catalog', exact: false },
  { label: 'Utilisateurs', path: '/admin/users', exact: false },
  { label: 'Avis', path: '/admin/reviews', exact: false },
  { label: 'Réservations', path: '/admin/reservations', exact: false },
];

/** Frame of the administration pages: a side navigation on large screens, a scrollable bar on small ones. */
@Component({
  selector: 'mt-admin-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="border-b border-sand-200 bg-cedar-900 text-sand-50">
      <div class="container-page flex flex-wrap items-center justify-between gap-2 py-4">
        <p class="text-xs font-semibold tracking-[0.2em] text-sand-200 uppercase">Administration</p>
        <a routerLink="/" class="text-sm font-medium text-sand-100 underline-offset-4 hover:underline [--focus-ring:var(--color-sand-100)]">Retour au site</a>
      </div>
    </div>
    <div class="container-page grid gap-6 py-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10 lg:py-10">
      <nav aria-label="Navigation de l’administration" class="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0">
        <ul class="flex gap-2 lg:sticky lg:top-24 lg:flex-col lg:gap-1">
          @for (item of nav; track item.path) {
            <li class="shrink-0">
              <a
                [routerLink]="item.path"
                routerLinkActive="bg-terracotta-600 !text-white hover:!bg-terracotta-700"
                [routerLinkActiveOptions]="{ exact: item.exact }"
                ariaCurrentWhenActive="page"
                class="flex min-h-11 items-center rounded-control px-4 text-sm font-semibold whitespace-nowrap text-ink hover:bg-sand-100"
              >{{ item.label }}</a>
            </li>
          }
        </ul>
      </nav>
      <div class="min-w-0">
        <router-outlet />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class AdminLayout {
  protected readonly nav = ADMIN_NAV;
}
