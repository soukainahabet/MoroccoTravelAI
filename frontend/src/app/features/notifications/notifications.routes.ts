import { Routes } from '@angular/router';

import { authGuard } from '../../core/auth/auth.guards';

/** User notifications (`/api/users/me/notifications`). Lazy-loaded under `/notifications`. */
const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    title: 'Mes notifications · MoroccoTravelAI',
    loadComponent: () => import('./notification-list/notification-list'),
  },
];

export default routes;
