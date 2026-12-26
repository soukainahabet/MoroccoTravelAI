import { Routes } from '@angular/router';

/** Destinations: catalog and detail. Lazy-loaded under `/destinations`. */
const routes: Routes = [
  {
    path: '',
    title: 'Destinations · MoroccoTravelAI',
    loadComponent: () => import('./destination-list/destination-list'),
  },
  {
    // The component sets the final title (destination name) once loaded.
    path: ':id',
    title: 'Destination · MoroccoTravelAI',
    loadComponent: () => import('./destination-detail/destination-detail'),
  },
];

export default routes;
