import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { NotificationService } from '../../features/notifications/data-access/notification.service';
import { Logo } from '../../shared/components/logo/logo';
import { ACCOUNT_NAV, ADMIN_NAV_ITEM, MAIN_NAV, NavItem } from '../navigation';

/**
 * Sticky site header: brand, main navigation, account actions (sign in / sign up, or the user menu once signed in)
 * and the mobile/tablet menu.
 */
@Component({
  selector: 'mt-header',
  imports: [RouterLink, RouterLinkActive, Logo],
  templateUrl: './header.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'closeMenu(true); closeUserMenu(true)',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class Header {
  protected readonly navItems = MAIN_NAV;
  protected readonly menuOpen = signal(false);
  protected readonly userMenuOpen = signal(false);

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly user = this.auth.user;
  private readonly notifications = inject(NotificationService);
  /** Unread notifications of the signed-in user (0 while unknown). */
  protected readonly unread = computed(() => this.notifications.unread() ?? 0);
  protected readonly unreadLabel = computed(() => {
    const count = this.unread();
    return count === 0 ? 'Notifications' : `Notifications, ${count} non lue${count > 1 ? 's' : ''}`;
  });
  /** User menu entries; « Administration » only for an ADMIN (the `/admin` routes are guarded as well). */
  protected readonly accountItems = computed<readonly NavItem[]>(() =>
    this.auth.isAdmin() ? [...ACCOUNT_NAV, ADMIN_NAV_ITEM] : ACCOUNT_NAV,
  );
  /** Initials of the first and last name, shown in the avatar of the user menu. */
  protected readonly initials = computed(() => {
    const user = this.user();
    return user ? `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase() : '';
  });

  private readonly menuButton = viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly userMenuButton = viewChild<ElementRef<HTMLButtonElement>>('userMenuButton');
  private readonly userMenu = viewChild<ElementRef<HTMLElement>>('userMenu');

  constructor() {
    // Unread count: read once per session (sign-in or restore), cleared on sign-out; the notifications page keeps it
    // in step afterwards. A failure only hides the badge.
    effect(() => {
      const userId = this.user()?.id ?? null;
      untracked(() => {
        if (userId === null) {
          this.notifications.resetUnread();
        } else {
          this.notifications.unreadCount().subscribe({ error: () => undefined });
        }
      });
    });
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.closeMenu();
        this.userMenuOpen.set(false);
      });
  }

  protected toggleUserMenu(): void {
    this.userMenuOpen.update((open) => !open);
  }

  protected closeUserMenu(restoreFocus = false): void {
    if (!this.userMenuOpen()) {
      return;
    }
    this.userMenuOpen.set(false);
    if (restoreFocus) {
      this.userMenuButton()?.nativeElement.focus();
    }
  }

  /** A click outside the user menu closes it. */
  protected onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node | null;
    if (
      this.userMenuOpen() &&
      target &&
      !this.userMenu()?.nativeElement.contains(target) &&
      !this.userMenuButton()?.nativeElement.contains(target)
    ) {
      this.userMenuOpen.set(false);
    }
  }

  protected logout(): void {
    this.userMenuOpen.set(false);
    this.closeMenu();
    this.auth.logout().subscribe(() => void this.router.navigateByUrl('/'));
  }

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  /** Closes the menu; after Escape, gives focus back to the toggle button. */
  protected closeMenu(restoreFocus = false): void {
    if (!this.menuOpen()) {
      return;
    }
    this.menuOpen.set(false);
    if (restoreFocus) {
      this.menuButton().nativeElement.focus();
    }
  }
}
