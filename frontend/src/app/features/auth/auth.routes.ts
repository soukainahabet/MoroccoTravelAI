import { Routes } from '@angular/router';

import { guestGuard } from '../../core/auth/auth.guards';

/** Login and registration. Lazy-loaded under `/auth`; a signed-in user is sent to the account page. */
const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login',
    title: 'Connexion · MoroccoTravelAI',
    canActivate: [guestGuard],
    loadComponent: () => import('./login/login'),
  },
  {
    path: 'register',
    title: 'Créer un compte · MoroccoTravelAI',
    canActivate: [guestGuard],
    loadComponent: () => import('./register/register'),
  },
];

export default routes;
