import { Routes } from '@angular/router';

/**
 * Tourist catalog: accommodations, restaurants, activities and events. Lazy-loaded under `/catalog`.
 * Each type has its own list and detail pages, named like the backend resource (`/api/accommodations`…).
 * Detail components set the final title (listing name) once loaded.
 */
const routes: Routes = [
  {
    path: 'accommodations',
    title: 'Hébergements · MoroccoTravelAI',
    loadComponent: () => import('./accommodations/accommodation-list/accommodation-list'),
  },
  {
    path: 'accommodations/:id',
    title: 'Hébergement · MoroccoTravelAI',
    loadComponent: () => import('./accommodations/accommodation-detail/accommodation-detail'),
  },
  {
    path: 'restaurants',
    title: 'Restaurants · MoroccoTravelAI',
    loadComponent: () => import('./restaurants/restaurant-list/restaurant-list'),
  },
  {
    path: 'restaurants/:id',
    title: 'Restaurant · MoroccoTravelAI',
    loadComponent: () => import('./restaurants/restaurant-detail/restaurant-detail'),
  },
  {
    path: 'activities',
    title: 'Activités · MoroccoTravelAI',
    loadComponent: () => import('./activities/activity-list/activity-list'),
  },
  {
    path: 'activities/:id',
    title: 'Activité · MoroccoTravelAI',
    loadComponent: () => import('./activities/activity-detail/activity-detail'),
  },
  {
    path: 'events',
    title: 'Événements · MoroccoTravelAI',
    loadComponent: () => import('./events/event-list/event-list'),
  },
  {
    path: 'events/:id',
    title: 'Événement · MoroccoTravelAI',
    loadComponent: () => import('./events/event-detail/event-detail'),
  },
];

export default routes;
