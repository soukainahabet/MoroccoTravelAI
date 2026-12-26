import { Routes } from '@angular/router';

import { authGuard } from '../../core/auth/auth.guards';

/** Travel planner: trips organised day by day, stored as itineraries. Lazy-loaded under `/planner`. */
const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'new' },
      { path: 'new', title: 'Planifier un séjour · MoroccoTravelAI', loadComponent: () => import('./planner-new/planner-form') },
      { path: ':id', title: 'Programme · MoroccoTravelAI', loadComponent: () => import('./planner-view/planner-view') },
      { path: ':id/edit', title: 'Modifier le voyage · MoroccoTravelAI', loadComponent: () => import('./planner-new/planner-form') },
    ],
  },
];

export default routes;
