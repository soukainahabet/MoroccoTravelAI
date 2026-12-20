import { Routes } from '@angular/router';

import { authGuard } from '../../core/auth/auth.guards';

/** AI travel assistant (signed-in users). Lazy-loaded under `/assistant`. */
const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    title: 'Assistant de voyage IA · MoroccoTravelAI',
    loadComponent: () => import('./assistant-page/assistant-page'),
  },
];

export default routes;
