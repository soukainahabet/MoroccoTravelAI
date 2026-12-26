import { InjectionToken } from '@angular/core';

/** Current instant, injectable so that time-dependent views (greeting, "upcoming" periods) are testable. */
export const CLOCK = new InjectionToken<() => Date>('CLOCK', { providedIn: 'root', factory: () => () => new Date() });
