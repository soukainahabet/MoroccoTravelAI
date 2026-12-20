import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { Reservation, RESERVATION_LIMITS, ReservableType, ReservationStatus } from '../../core/api/reservation';
import { formatDay, formatPeriod, moroccoToday } from '../catalog/shared/catalog-format';

/** Client-side mirror of the backend rules of `ReservationService` (dates in Morocco local time). */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function utcDay(iso: string): number | null {
  if (!ISO_DAY.test(iso)) {
    return null;
  }
  const time = Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return Number.isNaN(time) ? null : time;
}

/** `yyyy-MM-dd` + n days. */
export function addDays(iso: string, days: number): string {
  const time = utcDay(iso);
  return time === null ? iso : new Date(time + days * 86_400_000).toISOString().slice(0, 10);
}

/** Calendar days from `start` to `end` (nights of a stay); null when a date is invalid. */
export function nightsBetween(start: string, end: string): number | null {
  const [from, to] = [utcDay(start), utcDay(end)];
  return from === null || to === null ? null : Math.round((to - from) / 86_400_000);
}

/**
 * Group validator of the reservation form (`startDate`, `endDate`), same rules and messages as the backend:
 * start between today and one year ahead; accommodation: departure required, 1 to 30 nights.
 * Errors: `startPast`, `startTooFar`, `endRequired`, `endBeforeStart`, `tooManyNights` on the group.
 */
export function reservationDates(type: () => ReservableType, today: () => string = moroccoToday): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const start = group.get('startDate')?.value as string;
    const end = group.get('endDate')?.value as string;
    if (!start) {
      return null; // `required` on the control
    }
    const now = today();
    if (start < now) {
      return { startPast: true };
    }
    if (start > addDays(now, RESERVATION_LIMITS.maxDaysAhead)) {
      return { startTooFar: true };
    }
    if (type() !== 'ACCOMMODATION') {
      return null;
    }
    if (!end) {
      return { endRequired: true };
    }
    const nights = nightsBetween(start, end);
    if (nights === null || nights < 1) {
      return { endBeforeStart: true };
    }
    return nights > RESERVATION_LIMITS.maxNights ? { tooManyNights: true } : null;
  };
}

/** French message of the date error of the reservation form, if any. */
export function reservationDateError(errors: ValidationErrors | null): string | null {
  if (!errors) return null;
  if (errors['startPast']) return 'La date de début ne peut pas être dans le passé.';
  if (errors['startTooFar']) return `La date de début doit être dans les ${RESERVATION_LIMITS.maxDaysAhead} prochains jours.`;
  if (errors['endRequired']) return 'La date de départ est obligatoire pour un hébergement.';
  if (errors['endBeforeStart']) return 'La date de départ doit être postérieure à la date d’arrivée.';
  if (errors['tooManyNights']) return `Une demande ne peut pas dépasser ${RESERVATION_LIMITS.maxNights} nuits.`;
  return null;
}

/**
 * Whether the requester may cancel: a pending or confirmed request whose start date is not past
 * (Morocco time; the start day itself is still cancellable, as on the server).
 */
export function canCancel(reservation: Pick<Reservation, 'status' | 'startDate'>, today: string = moroccoToday()): boolean {
  return (reservation.status === 'PENDING' || reservation.status === 'CONFIRMED') && reservation.startDate >= today;
}

/** "le 12 mars 2027" (activity) or "du 12 mars au 14 mars 2027 · 2 nuits" (accommodation). */
export function reservationPeriod(reservation: Pick<Reservation, 'startDate' | 'endDate'>): string {
  if (!reservation.endDate) {
    return `le ${formatDay(reservation.startDate)}`;
  }
  const nights = nightsBetween(reservation.startDate, reservation.endDate);
  const period = formatPeriod(reservation.startDate, reservation.endDate);
  return nights && nights > 0 ? `${period} · ${nights} nuit${nights > 1 ? 's' : ''}` : period;
}

export function guestsLabel(guests: number): string {
  return `${guests} personne${guests > 1 ? 's' : ''}`;
}

/** Badge colours of a status (text contrast ≥ 4.5:1 on its background). */
export const RESERVATION_STATUS_TONES: Readonly<Record<ReservationStatus, string>> = {
  PENDING: 'bg-sand-200 text-sand-900',
  CONFIRMED: 'bg-cedar-100 text-cedar-800',
  REJECTED: 'bg-terracotta-100 text-terracotta-900',
  CANCELLED: 'bg-sand-100 text-ink-muted',
};

/** Parses the `?status=` query param; null for "all" or an unknown value. */
export function parseStatus(raw: string | null | undefined): ReservationStatus | null {
  return raw === 'PENDING' || raw === 'CONFIRMED' || raw === 'REJECTED' || raw === 'CANCELLED' ? raw : null;
}
