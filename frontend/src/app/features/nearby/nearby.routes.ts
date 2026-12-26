import { Routes } from '@angular/router';

/** Places around the user (public). Lazy-loaded under `/nearby`; the position is only requested after a click. */
const routes: Routes = [
  {
    path: '',
    title: 'Autour de moi · MoroccoTravelAI',
    loadComponent: () => import('./nearby-page/nearby-page'),
  },
];

export default routes;
