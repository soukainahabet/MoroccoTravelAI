import { Routes } from '@angular/router';

import { authGuard } from '../../core/auth/auth.guards';

/** The signed-in user's itineraries and their steps (`/api/itineraries`). Lazy-loaded under `/itineraries`. */
const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    children: [
      { path: '', title: 'Mes itinéraires · MoroccoTravelAI', loadComponent: () => import('./itinerary-list/itinerary-list') },
      { path: 'new', title: 'Nouvel itinéraire · MoroccoTravelAI', loadComponent: () => import('./itinerary-form/itinerary-form') },
      { path: ':id', title: 'Itinéraire · MoroccoTravelAI', loadComponent: () => import('./itinerary-detail/itinerary-detail') },
      { path: ':id/edit', title: 'Modifier l’itinéraire · MoroccoTravelAI', loadComponent: () => import('./itinerary-form/itinerary-form') },
    ],
  },
];

export default routes;
