import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { authInterceptor } from './auth.interceptor';
import { authResponse } from './auth.testing';
import { AuthService } from './auth.service';
import { readRefreshToken } from './token-storage';

const API = environment.apiBaseUrl;
const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve));

describe('authInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let auth: AuthService;

  const signIn = async () => {
    const done = firstValueFrom(auth.login({ email: 'a', password: 'b' }));
    http.expectOne(`${API}/auth/login`).flush(authResponse());
    await done;
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('sends public calls without token when signed out', async () => {
    const done = firstValueFrom(client.get(`${API}/destinations`));
    await flushMicrotasks();
    const req = http.expectOne(`${API}/destinations`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
    await done;
  });

  it('adds the bearer token to API calls, never to other sites', async () => {
    await signIn();
    const done = firstValueFrom(client.get(`${API}/itineraries`));
    await flushMicrotasks();
    const api = http.expectOne(`${API}/itineraries`);
    expect(api.request.headers.get('Authorization')).toBe('Bearer access-1');
    api.flush({});

    const other = firstValueFrom(client.get('https://tile.example.org/1.png'));
    const external = http.expectOne('https://tile.example.org/1.png');
    expect(external.request.headers.has('Authorization')).toBe(false);
    external.flush({});
    await Promise.all([done, other]);
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    await signIn();
    const done = firstValueFrom(client.get<{ ok: boolean }>(`${API}/users/me`));
    await flushMicrotasks();
    http.expectOne(`${API}/users/me`).flush(null, { status: 401, statusText: 'Unauthorized' });
    await flushMicrotasks();
    http.expectOne(`${API}/auth/refresh`).flush(authResponse('access-2', 'refresh-2'));
    await flushMicrotasks();
    const retry = http.expectOne(`${API}/users/me`);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer access-2');
    retry.flush({ ok: true });
    expect(await done).toEqual({ ok: true });
  });

  it('ends the session and goes to the login page when the refresh is refused', async () => {
    await signIn();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/itineraries/4');
    const done = firstValueFrom(client.get(`${API}/itineraries/4`)).catch((e) => e);
    await flushMicrotasks();
    http.expectOne(`${API}/itineraries/4`).flush(null, { status: 401, statusText: 'Unauthorized' });
    await flushMicrotasks();
    http.expectOne(`${API}/auth/refresh`).flush(null, { status: 401, statusText: 'Unauthorized' });

    expect((await done).status).toBe(401);
    await flushMicrotasks();
    expect(auth.isAuthenticated()).toBe(false);
    expect(readRefreshToken()).toBeNull();
    expect(router.url).toBe('/auth/login?returnUrl=%2Fitineraries%2F4&reason=expired');
  });

  it('lets a 403 reach the page untouched', async () => {
    await signIn();
    const done = firstValueFrom(client.get(`${API}/admin/users`)).catch((e) => e);
    await flushMicrotasks();
    http.expectOne(`${API}/admin/users`).flush(null, { status: 403, statusText: 'Forbidden' });
    expect((await done).status).toBe(403);
    expect(auth.isAuthenticated()).toBe(true);
  });
});
