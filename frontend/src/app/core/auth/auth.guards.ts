import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AuthService } from './auth.service';
import { LoginReason } from './return-url';

/** Pages of a signed-in user: otherwise the login page, then back here. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  if (auth.isAuthenticated()) {
    return true;
  }
  const reason: LoginReason = 'required';
  const login = inject(Router).createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url, reason } });
  return auth.validAccessToken().pipe(
    map((token) => (token ? true : login)),
    catchError(() => of(login)),
  );
};

/** Login and registration pages: a signed-in user goes to the account page instead. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? inject(Router).createUrlTree(['/account']) : true;
};

/**
 * Administration pages (role ADMIN): a visitor goes to the login page (then back here), a signed-in user
 * without the ADMIN role to the "access denied" page. The API checks the role again on every call.
 */
export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const decide = () => (auth.isAdmin() ? true : router.createUrlTree(['/admin/forbidden']));
  if (auth.isAuthenticated()) {
    return decide();
  }
  const reason: LoginReason = 'required';
  const login = router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url, reason } });
  return auth.validAccessToken().pipe(
    map((token) => (token ? decide() : login)),
    catchError(() => of(login)),
  );
};
