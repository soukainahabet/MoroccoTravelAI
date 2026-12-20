import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, of, switchMap, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { LoginReason } from './return-url';

const withToken = (request: HttpRequest<unknown>, token: string | null) =>
  token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;

/**
 * Adds the access token to API calls (never to `/api/auth/*`, nor to other sites). Before expiry the token is
 * refreshed; a 401 triggers one refresh and one retry. When the session cannot be renewed, it ends and the user
 * is sent to the login page (with the page to come back to). A 403 is left to the page (message).
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const api = environment.apiBaseUrl;
  if (!request.url.startsWith(`${api}/`) || request.url.startsWith(`${api}/auth/`)) {
    return next(request);
  }
  const auth = inject(AuthService);
  const router = inject(Router);
  const wasSignedIn = auth.isAuthenticated();

  const sessionLost = () => {
    auth.clear();
    const reason: LoginReason = 'expired';
    void router.navigate(['/auth/login'], { queryParams: { returnUrl: router.url, reason } });
  };

  return auth.validAccessToken().pipe(
    // Refresh refused: send the request without token (public reads still work).
    catchError(() => of(null)),
    switchMap((token) =>
      next(withToken(request, token)).pipe(
        catchError((error: unknown) => {
          if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
            return throwError(() => error);
          }
          if (token === null) {
            if (wasSignedIn) sessionLost();
            return throwError(() => error);
          }
          // Token rejected (revoked, account changed…): one refresh, one retry.
          return auth.refresh().pipe(
            catchError(() => {
              sessionLost();
              return throwError(() => error);
            }),
            switchMap((fresh) => next(withToken(request, fresh))),
          );
        }),
      ),
    ),
  );
};
