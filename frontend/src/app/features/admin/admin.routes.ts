import { Routes } from '@angular/router';

import { adminGuard } from '../../core/auth/auth.guards';

/**
 * Administration: dashboard, destinations, catalog (and their media), users, reviews and reservations.
 * Lazy-loaded under `/admin`; every page but the 403 page requires the ADMIN role (`adminGuard`).
 */
const routes: Routes = [
  {
    path: 'forbidden',
    title: 'Accès refusé · MoroccoTravelAI',
    loadComponent: () => import('./layout/admin-forbidden'),
  },
  {
    path: '',
    canActivate: [adminGuard],
    loadComponent: () => import('./layout/admin-layout'),
    children: [
      { path: '', title: 'Administration · MoroccoTravelAI', loadComponent: () => import('./dashboard/admin-dashboard') },
      {
        path: 'destinations',
        title: 'Destinations · Administration',
        loadComponent: () => import('./destinations/destination-admin-list'),
      },
      {
        path: 'destinations/new',
        title: 'Nouvelle destination · Administration',
        loadComponent: () => import('./destinations/destination-admin-form'),
      },
      {
        path: 'destinations/:id/edit',
        title: 'Modifier la destination · Administration',
        loadComponent: () => import('./destinations/destination-admin-form'),
      },
      { path: 'catalog', title: 'Catalogue · Administration', loadComponent: () => import('./catalog/listing-admin-list') },
      {
        path: 'catalog/new/:resource',
        title: 'Nouveau service · Administration',
        loadComponent: () => import('./catalog/listing-admin-form'),
      },
      {
        path: 'catalog/:resource/:id/edit',
        title: 'Modifier le service · Administration',
        loadComponent: () => import('./catalog/listing-admin-form'),
      },
      { path: 'users', title: 'Utilisateurs · Administration', loadComponent: () => import('./users/user-admin-list') },
      { path: 'users/:id', title: 'Utilisateur · Administration', loadComponent: () => import('./users/user-admin-detail') },
      { path: 'reviews', title: 'Modération des avis · Administration', loadComponent: () => import('./reviews/review-moderation') },
      {
        path: 'reservations',
        title: 'Réservations · Administration',
        loadComponent: () => import('./reservations/reservation-admin-list'),
      },
      {
        path: 'reservations/:id',
        title: 'Demande de réservation · Administration',
        loadComponent: () => import('./reservations/reservation-admin-detail'),
      },
    ],
  },
];

export default routes;
