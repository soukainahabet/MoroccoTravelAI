import { Routes } from '@angular/router';

import { authGuard } from '../../core/auth/auth.guards';

/** Reservation requests, without payment (`/api/reservations`). Lazy-loaded under `/reservations`. */
const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    children: [
      { path: '', title: 'Mes réservations · MoroccoTravelAI', loadComponent: () => import('./reservation-list/reservation-list') },
      { path: ':id', title: 'Réservation · MoroccoTravelAI', loadComponent: () => import('./reservation-detail/reservation-detail') },
    ],
  },
];

export default routes;
