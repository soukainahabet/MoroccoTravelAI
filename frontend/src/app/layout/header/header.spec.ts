import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { authResponse } from '../../core/auth/auth.testing';

import { MAIN_NAV } from '../navigation';
import { Header } from './header';

describe('Header', () => {
  let fixture: ComponentFixture<Header>;
  let element: HTMLElement;

  const toggle = () => element.querySelector<HTMLButtonElement>('button[aria-controls="mobile-menu"]')!;
  const panel = () => element.querySelector<HTMLElement>('#mobile-menu')!;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '**', children: [] }]), provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(Header);
    element = fixture.nativeElement;
    await fixture.whenStable();
  });

  it('links every main navigation entry in the desktop navigation', () => {
    const links = [...element.querySelectorAll<HTMLAnchorElement>('nav.lg\\:block a')];

    expect(links.map((a) => a.getAttribute('href'))).toEqual(MAIN_NAV.map((item) => item.path));
  });

  it('starts with the mobile menu closed', () => {
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().getAttribute('aria-label')).toBe('Ouvrir le menu');
    expect(panel().classList).toContain('hidden');
  });

  it('opens and closes the mobile menu with the toggle button', async () => {
    toggle().click();
    await fixture.whenStable();

    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(toggle().getAttribute('aria-label')).toBe('Fermer le menu');
    expect(panel().classList).not.toContain('hidden');

    toggle().click();
    await fixture.whenStable();

    expect(toggle().getAttribute('aria-expanded')).toBe('false');
  });

  it('closes the menu on Escape and returns focus to the toggle button', async () => {
    toggle().click();
    await fixture.whenStable();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();

    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle());
  });

  it('closes the menu after a navigation', async () => {
    toggle().click();
    await fixture.whenStable();

    await TestBed.inject(Router).navigateByUrl('/destinations');
    await fixture.whenStable();

    expect(toggle().getAttribute('aria-expanded')).toBe('false');
  });

  async function signIn(roles: ('USER' | 'ADMIN')[], unread = 0): Promise<void> {
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    const done = firstValueFrom(auth.login({ email: 'a@example.ma', password: 'secret' }));
    http.expectOne(`${environment.apiBaseUrl}/auth/login`).flush(authResponse('access', 'refresh', { roles }));
    await done;
    fixture.detectChanges();
    await fixture.whenStable();
    http.expectOne(`${environment.apiBaseUrl}/users/me/notifications/unread-count`).flush({ unread });
    fixture.detectChanges();
    await fixture.whenStable();
  }

  const adminLinks = () => [...element.querySelectorAll<HTMLAnchorElement>('a[href="/admin"]')];

  it('hides the Administration link from anonymous visitors and regular users', async () => {
    expect(adminLinks()).toHaveLength(0);

    await signIn(['USER']);

    expect(adminLinks()).toHaveLength(0);
    expect(element.querySelector('a[href="/assistant"]')).not.toBeNull();
  });

  it('shows the Administration link to an ADMIN account', async () => {
    await signIn(['USER', 'ADMIN']);

    expect(adminLinks().length).toBeGreaterThan(0);
    expect(adminLinks()[0].textContent).toContain('Administration');
  });

  it('shows the unread notifications badge once signed in', async () => {
    expect(element.querySelector('a[href="/notifications"]')).toBeNull();

    await signIn(['USER'], 3);

    const badges = element.querySelectorAll('[data-testid="unread-badge"]');
    expect(badges.length).toBeGreaterThan(0);
    expect(badges[0].textContent?.trim()).toBe('3');
    expect(element.querySelector('a[href="/notifications"]')!.getAttribute('aria-label')).toBe('Notifications, 3 non lues');
  });

  it('shows no badge when every notification is read', async () => {
    await signIn(['USER'], 0);

    expect(element.querySelectorAll('[data-testid="unread-badge"]')).toHaveLength(0);
  });
});
