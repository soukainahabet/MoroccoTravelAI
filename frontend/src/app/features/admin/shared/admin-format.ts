import { ReservationStatus } from '../../../core/api/admin';
import { TargetType } from '../../../core/api/itinerary';

/** Display helpers of the administration (French locale). */

const DATE_TIME = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
const DATE = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' });

/** "12 mars 2027 à 14:05" (local time); the raw value when it is not a date. */
export function formatInstant(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : DATE_TIME.format(date);
}

/** "12 mars 2027" (account creation dates). */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : DATE.format(date);
}

/** "★★★★☆" for a 1–5 rating. */
export function stars(rating: number): string {
  const r = Math.max(0, Math.min(5, Math.round(rating)));
  return '★'.repeat(r) + '☆'.repeat(5 - r);
}

/** Kind of the element a review or a reservation targets. */
export const TARGET_TYPE_LABELS: Readonly<Record<TargetType, string>> = {
  DESTINATION: 'Destination',
  ACCOMMODATION: 'Hébergement',
  RESTAURANT: 'Restaurant',
  ACTIVITY: 'Activité',
  EVENT: 'Événement',
};

/** Badge classes of each reservation status (pending stands out). */
export const RESERVATION_STATUS_CLASSES: Readonly<Record<ReservationStatus, string>> = {
  PENDING: 'bg-terracotta-600 text-white',
  CONFIRMED: 'bg-cedar-100 text-cedar-800',
  REJECTED: 'bg-terracotta-100 text-terracotta-900',
  CANCELLED: 'bg-sand-200 text-sand-900',
};
