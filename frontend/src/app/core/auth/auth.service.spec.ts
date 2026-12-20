import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { authResponse } from './auth.testing';
import { AuthService } from './auth.service';
import { readRefreshToken, REFRESH_TOKEN_KEY } from './token-storage';

const AUTH = `${environment.apiBaseUrl}/auth`;

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('signs in, keeps the access token in memory and only the refresh token in storage', async () => {
    const done = firstValueFrom(auth.login({ email: 'amal@example.ma', password: 'secret12' }));
    const req = http.expectOne(`${AUTH}/login`);
    expect(req.request.body).toEqual({ email: 'amal@example.ma', password: 'secret12' });
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush(authResponse());

    expect((await done).firstName).toBe('Amal');
    expect(auth.isAuthenticated()).toBe(true);
    expect(readRefreshToken()).toBe('refresh-1');
    expect(JSON.stringify(localStorage)).not.toContain('access-1');
    expect(await firstValueFrom(auth.validAccessToken())).toBe('access-1');
  });

  it('registers and signs in the new account', async () => {
    const done = firstValueFrom(auth.register({ email: 'a@b.ma', password: 'secret12', firstName: 'A', lastName: 'B' }));
    http.expectOne(`${AUTH}/register`).flush(authResponse(), { status: 201, statusText: 'Created' });
    await done;
    expect(auth.user()?.email).toBe('amal@example.ma');
  });

  it('shares one refresh between concurrent callers and rotates the stored token', async () => {
    localStorage.setItem(REFRESH_TOKEN_KEY, 'refresh-0');
    const first = firstValueFrom(auth.refresh());
    const second = firstValueFrom(auth.refresh());
    await Promise.resolve();
    const req = http.expectOne(`${AUTH}/refresh`);
    expect(req.request.body).toEqual({ refreshToken: 'refresh-0' });
    req.flush(authResponse('access-2', 'refresh-2'));

    expect(await first).toBe('access-2');
    expect(await second).toBe('access-2');
    expect(readRefreshToken()).toBe('refresh-2');
  });

  it('ends the session when the refresh token is rejected, but keeps it on a network error', async () => {
    localStorage.setItem(REFRESH_TOKEN_KEY, 'refresh-0');
    const offline = firstValueFrom(auth.refresh()).catch((e) => e);
    await Promise.resolve();
    http.expectOne(`${AUTH}/refresh`).flush(null, { status: 0, statusText: 'Unknown Error' });
    await offline;
    expect(readRefreshToken()).toBe('refresh-0');

    const rejected = firstValueFrom(auth.refresh()).catch((e) => e);
    await Promise.resolve();
    http.expectOne(`${AUTH}/refresh`).flush({ status: 401, message: 'Session expirée' }, { status: 401, statusText: 'Unauthorized' });
    expect((await rejected).status).toBe(401);
    expect(readRefreshToken()).toBeNull();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('restores the session at startup, and does nothing without stored token', async () => {
    await auth.restoreSession();
    http.expectNone(`${AUTH}/refresh`);

    localStorage.setItem(REFRESH_TOKEN_KEY, 'refresh-0');
    const restored = auth.restoreSession();
    await Promise.resolve();
    http.expectOne(`${AUTH}/refresh`).flush(authResponse());
    await restored;
    expect(auth.user()?.firstName).toBe('Amal');
  });

  it('logs out locally and revokes the refresh token on the server', async () => {
    const done = firstValueFrom(auth.login({ email: 'a', password: 'b' }));
    http.expectOne(`${AUTH}/login`).flush(authResponse());
    await done;

    const out = firstValueFrom(auth.logout());
    expect(auth.isAuthenticated()).toBe(false);
    expect(readRefreshToken()).toBeNull();
    const req = http.expectOne(`${AUTH}/logout`);
    expect(req.request.body).toEqual({ refreshToken: 'refresh-1' });
    req.flush(null, { status: 500, statusText: 'Error' });
    await out;
  });
});
