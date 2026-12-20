import { HttpBackend, HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { catchError, defer, finalize, firstValueFrom, from, map, Observable, of, shareReplay, timeout } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthResponse, LoginRequest, RegisterRequest, User } from '../api/auth';
import { readRefreshToken, REFRESH_TOKEN_KEY, writeRefreshToken } from './token-storage';

/** Refresh the access token slightly before it expires, to avoid a failed request. */
const EXPIRY_MARGIN_MS = 30_000;
const REFRESH_LOCK = 'mt-refresh-token';
const RESTORE_TIMEOUT_MS = 5_000;

/**
 * Session of the signed-in user. Talks to `/api/auth/*` through `HttpBackend` (outside the interceptors), so that
 * authentication calls are never retried or decorated with a token.
 * Refresh tokens are single-use and their reuse revokes every session: refreshes are therefore shared within the
 * page and serialized across tabs (Web Locks), each one reading the latest stored token.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly baseUrl = `${environment.apiBaseUrl}/auth`;

  private readonly session = signal<{ user: User; accessToken: string; expiresAt: number } | null>(null);
  private refreshing: Observable<string> | null = null;

  readonly user = computed(() => this.session()?.user ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly isAdmin = computed(() => this.user()?.roles.includes('ADMIN') ?? false);

  constructor() {
    // Sign-out in another tab removes the stored token: end the session here too.
    const onStorage = (event: StorageEvent) => {
      if (event.key === REFRESH_TOKEN_KEY && event.newValue === null) {
        this.session.set(null);
      }
    };
    window.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', onStorage));
  }

  login(request: LoginRequest): Observable<User> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/login`, request).pipe(map((response) => this.start(response)));
  }

  register(request: RegisterRequest): Observable<User> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/register`, request).pipe(map((response) => this.start(response)));
  }

  /** Revokes the refresh token on the server (best effort) and always ends the local session. */
  logout(): Observable<void> {
    const refreshToken = readRefreshToken();
    this.clear();
    if (!refreshToken) {
      return of(undefined);
    }
    return this.http.post<void>(`${this.baseUrl}/logout`, { refreshToken }).pipe(
      map(() => undefined),
      catchError(() => of(undefined)),
    );
  }

  /** Ends the local session without calling the server (expired or revoked session). */
  clear(): void {
    this.session.set(null);
    this.refreshing = null;
    writeRefreshToken(null);
  }

  /** Updates the user shown in the interface after a profile change. */
  updateUser(user: User): void {
    this.session.update((current) => (current ? { ...current, user } : current));
  }

  /**
   * A valid access token: the current one, or a refreshed one when it is about to expire.
   * Null without session; errors only when the refresh itself fails.
   */
  validAccessToken(): Observable<string | null> {
    const current = this.session();
    if (current && current.expiresAt - Date.now() > EXPIRY_MARGIN_MS) {
      return of(current.accessToken);
    }
    return current || readRefreshToken() ? this.refresh() : of(null);
  }

  /** Exchanges the stored refresh token for a new pair; concurrent calls share the same request. */
  refresh(): Observable<string> {
    this.refreshing ??= defer(() => from(this.withLock(() => this.refreshOnce()))).pipe(
      finalize(() => (this.refreshing = null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.refreshing;
  }

  /** On startup: restores the session from the stored refresh token. Never fails. */
  restoreSession(): Promise<void> {
    if (!readRefreshToken()) {
      return Promise.resolve();
    }
    // Never block the start of the application for long: an unreachable server leaves the visitor signed out.
    return firstValueFrom(
      this.refresh().pipe(
        timeout(RESTORE_TIMEOUT_MS),
        map(() => undefined),
        catchError(() => of(undefined)),
      ),
    );
  }

  private async refreshOnce(): Promise<string> {
    const refreshToken = readRefreshToken();
    if (!refreshToken) {
      this.session.set(null);
      throw new HttpErrorResponse({ status: 401, statusText: 'No session' });
    }
    try {
      const response = await firstValueFrom(this.http.post<AuthResponse>(`${this.baseUrl}/refresh`, { refreshToken }));
      this.start(response);
      return response.accessToken;
    } catch (error) {
      // Rejected token (expired, revoked, reused): the session is over. A network error keeps it for later.
      if (error instanceof HttpErrorResponse && (error.status === 400 || error.status === 401)) {
        this.clear();
      }
      throw error;
    }
  }

  private withLock<T>(task: () => Promise<T>): Promise<T> {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    // The lock is held until `task` settles; `request` resolves with its result.
    return locks ? (locks.request(REFRESH_LOCK, task) as Promise<unknown> as Promise<T>) : task();
  }

  private start(response: AuthResponse): User {
    writeRefreshToken(response.refreshToken);
    this.session.set({
      user: response.user,
      accessToken: response.accessToken,
      expiresAt: Date.now() + response.expiresIn * 1000,
    });
    return response.user;
  }
}

