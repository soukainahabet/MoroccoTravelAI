import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { TravelEvent } from '../../../core/api/listing';
import { AuthService } from '../../../core/auth/auth.service';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { CLOCK } from '../../../core/time/clock';
import { formatDay, formatPeriod, moroccoToday } from '../../catalog/shared/catalog-format';
import { ListingService } from '../../catalog/data-access/listing.service';
import { addDays } from '../../planner/planner-model';
import { greeting } from './greeting';
import { LocalWeather } from './local-weather';

/** Number of days ahead covered by "upcoming events", and number of events shown. */
export const UPCOMING_EVENTS_DAYS = 30;
export const UPCOMING_EVENTS_MAX = 4;

export interface QuickAccess {
  readonly label: string;
  readonly description: string;
  readonly path: string;
  /** The route is guarded by `authGuard`: a visitor is sent to the login page, then back. */
  readonly signInRequired: boolean;
}

/** Shortcuts to existing routes only (see app.routes.ts and the feature routes). */
export const QUICK_ACCESS: readonly QuickAccess[] = [
  { label: 'Planifier un séjour', description: 'Votre programme jour par jour', path: '/planner/new', signInRequired: true },
  { label: 'Assistant IA', description: 'Un programme proposé à partir du catalogue', path: '/assistant', signInRequired: true },
  { label: 'Destinations', description: 'Villes, médinas, côtes et déserts', path: '/destinations', signInRequired: false },
  { label: 'Activités', description: 'Visites, excursions et ateliers', path: '/catalog/activities', signInRequired: false },
  { label: 'Autour de moi', description: 'Les lieux proches, par distance', path: '/nearby', signInRequired: false },
  { label: 'Carte', description: 'Le Maroc en un coup d’œil', path: '/map', signInRequired: false },
];

/**
 * Top of the homepage: greeting in Morocco local time (first name when signed in), local weather on request,
 * quick access to the main features, and the cultural events of the next 30 days from the real catalog (`GET /api/events?from&to`).
 */
@Component({
  selector: 'mt-home-dashboard',
  imports: [RouterLink, LocalWeather],
  templateUrl: './home-dashboard.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeDashboard {
  private readonly auth = inject(AuthService);
  private readonly now = inject(CLOCK)();

  protected readonly quickAccess = QUICK_ACCESS;
  protected readonly signedIn = this.auth.isAuthenticated;
  protected readonly greeting = computed(() => greeting(this.now, this.auth.user()?.firstName));
  protected readonly today = moroccoToday(this.now);
  protected readonly todayLabel = formatDay(this.today);
  protected readonly formatPeriod = formatPeriod;

  protected readonly events = toSignal<LoadState<TravelEvent[]>, LoadState<TravelEvent[]>>(
    toLoadState(
      inject(ListingService)
        .events(
          { from: this.today, to: addDays(this.today, UPCOMING_EVENTS_DAYS), status: 'ACTIVE' },
          { page: 0, size: UPCOMING_EVENTS_MAX, sort: 'startDate,asc' },
        )
        .pipe(map((page) => page.content.slice(0, UPCOMING_EVENTS_MAX))),
    ),
    { initialValue: LOADING },
  );
}
