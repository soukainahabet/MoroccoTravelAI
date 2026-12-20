import { Routes } from '@angular/router';

import { authGuard } from '../../core/auth/auth.guards';

/** Profile, name and password of the signed-in user (`/api/users/me`). Lazy-loaded under `/account`. */
const routes: Routes = [
  {
    path: '',
    title: 'Mon profil · MoroccoTravelAI',
    canActivate: [authGuard],
    loadComponent: () => import('./profile/profile'),
  },
];

export default routes;
