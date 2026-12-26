import { Routes } from '@angular/router';

import { Shell } from './layout/shell/shell';

/**
 * Root routes: every feature is lazy-loaded from its own `features/<name>/<name>.routes.ts`.
 * Access rules (see backend docs/ENDPOINTS.md): account, itineraries, planner, assistant, landmarks, favorites, reservations and
 * notifications are guarded by `authGuard` in their own routes; admin by `adminGuard` (ADMIN role, enforced by the API too).
 */
export const routes: Routes = [
  {
    path: '',
    component: Shell,
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'MoroccoTravelAI · Voyagez au Maroc',
        loadComponent: () => import('./features/home/home'),
      },
      { path: 'auth', loadChildren: () => import('./features/auth/auth.routes') },
      { path: 'account', loadChildren: () => import('./features/account/account.routes') },
      { path: 'destinations', loadChildren: () => import('./features/destinations/destinations.routes') },
      { path: 'catalog', loadChildren: () => import('./features/catalog/catalog.routes') },
      { path: 'map', title: 'Carte du Maroc · MoroccoTravelAI', loadComponent: () => import('./features/map/map-page/map-page') },
      { path: 'nearby', loadChildren: () => import('./features/nearby/nearby.routes') },
      { path: 'favorites', loadChildren: () => import('./features/favorites/favorites.routes') },
      { path: 'itineraries', loadChildren: () => import('./features/itineraries/itineraries.routes') },
      { path: 'planner', loadChildren: () => import('./features/planner/planner.routes') },
      { path: 'assistant', loadChildren: () => import('./features/assistant/assistant.routes') },
      { path: 'landmarks', loadChildren: () => import('./features/landmarks/landmarks.routes') },
      { path: 'reservations', loadChildren: () => import('./features/reservations/reservations.routes') },
      { path: 'notifications', loadChildren: () => import('./features/notifications/notifications.routes') },
      { path: 'admin', loadChildren: () => import('./features/admin/admin.routes') },
    ],
  },
  { path: '**', redirectTo: '' },
];
