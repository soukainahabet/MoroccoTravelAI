import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { adminGuard, authGuard, guestGuard } from './auth.guards';
import { authResponse } from './auth.testing';
import { AuthService } from './auth.service';
import { safeReturnUrl } from './return-url';

@Component({ template: '' })
class Blank {}

describe('auth guards', () => {
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'itineraries', canActivate: [authGuard], component: Blank },
          { path: 'auth/login', canActivate: [guestGuard], component: Blank },
          { path: 'account', component: Blank },
          { path: 'admin/forbidden', component: Blank },
          { path: 'admin', canActivate: [adminGuard], children: [{ path: '**', component: Blank }] },
          { path: '**', component: Blank },
        ]),
      ],
    });
    router = TestBed.inject(Router);
  });

  it('sends a visitor to the login page with the page to come back to', async () => {
    await router.navigateByUrl('/itineraries?page=2');
    expect(router.url).toBe('/auth/login?returnUrl=%2Fitineraries%3Fpage%3D2&reason=required');
  });

  it('lets a signed-in user in, and keeps them away from the login page', async () => {
    const auth = TestBed.inject(AuthService);
    const done = firstValueFrom(auth.login({ email: 'a', password: 'b' }));
    TestBed.inject(HttpTestingController).expectOne(`${environment.apiBaseUrl}/auth/login`).flush(authResponse());
    await done;

    await router.navigateByUrl('/itineraries');
    expect(router.url).toBe('/itineraries');
    await router.navigateByUrl('/auth/login');
    expect(router.url).toBe('/account');
  });

  it('only returns to internal pages', () => {
    expect(safeReturnUrl('/itineraries/3?x=1')).toBe('/itineraries/3?x=1');
    for (const unsafe of [null, undefined, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/auth/login']) {
      expect(safeReturnUrl(unsafe)).toBe('/');
    }
  });
  describe('adminGuard', () => {
    const signIn = async (roles: ('USER' | 'ADMIN')[]) => {
      const auth = TestBed.inject(AuthService);
      const done = firstValueFrom(auth.login({ email: 'a', password: 'b' }));
      TestBed.inject(HttpTestingController)
        .expectOne(`${environment.apiBaseUrl}/auth/login`)
        .flush(authResponse('access-1', 'refresh-1', { roles }));
      await done;
    };

    it('sends a visitor to the login page with the admin page to come back to', async () => {
      await router.navigateByUrl('/admin/users?page=2');
      expect(router.url).toBe('/auth/login?returnUrl=%2Fadmin%2Fusers%3Fpage%3D2&reason=required');
    });

    it('sends a signed-in user without the ADMIN role to the access denied page', async () => {
      await signIn(['USER']);
      await router.navigateByUrl('/admin');
      expect(router.url).toBe('/admin/forbidden');
    });

    it('lets an administrator in', async () => {
      await signIn(['USER', 'ADMIN']);
      await router.navigateByUrl('/admin/destinations');
      expect(router.url).toBe('/admin/destinations');
    });

    it('restores the session from the stored refresh token before deciding', async () => {
      localStorage.setItem('mt.refreshToken', 'refresh-0');
      const navigation = router.navigateByUrl('/admin');
      const http = TestBed.inject(HttpTestingController);
      const url = `${environment.apiBaseUrl}/auth/refresh`;
      let pending = http.match(url);
      for (let i = 0; i < 20 && pending.length === 0; i++) {
        await new Promise((resolve) => setTimeout(resolve));
        pending = http.match(url);
      }
      expect(pending.length).toBe(1);
      pending[0].flush(authResponse('access-2', 'refresh-2', { roles: ['ADMIN'] }));
      await navigation;
      expect(router.url).toBe('/admin');
    });
  });
});
