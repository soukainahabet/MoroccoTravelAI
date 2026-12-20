import { Routes } from '@angular/router';

import { authGuard } from '../../core/auth/auth.guards';

/** User favorites (`/api/users/me/favorites`). Lazy-loaded under `/favorites`. */
const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    title: 'Mes favoris · MoroccoTravelAI',
    loadComponent: () => import('./favorite-list/favorite-list'),
  },
];

export default routes;
