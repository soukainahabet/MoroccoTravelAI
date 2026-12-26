import { Routes } from '@angular/router';

import { authGuard } from '../../core/auth/auth.guards';

/** Landmark recognition from a photo (signed-in users). Lazy-loaded under `/landmarks`. */
const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    title: 'Reconnaître un monument · MoroccoTravelAI',
    loadComponent: () => import('./landmark-page/landmark-page'),
  },
];

export default routes;
