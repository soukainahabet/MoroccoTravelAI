import { TargetSummary, TargetType } from './itinerary';

/** Reservation requests WITHOUT payment nor stock (`ReservationController` records). Dates are ISO `yyyy-MM-dd`. */

/** `PENDING → CONFIRMED | REJECTED` (administrator), `PENDING | CONFIRMED → CANCELLED` (requester). */
export type ReservationStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';

export const RESERVATION_STATUSES: readonly ReservationStatus[] = ['PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED'];

export const RESERVATION_STATUS_LABELS: Readonly<Record<ReservationStatus, string>> = {
  PENDING: 'En attente',
  CONFIRMED: 'Confirmée',
  REJECTED: 'Refusée',
  CANCELLED: 'Annulée',
};

/** Only accommodations and activities can be requested (restaurants and events: 400). */
export type ReservableType = Extract<TargetType, 'ACCOMMODATION' | 'ACTIVITY'>;

export function isReservable(type: TargetType): type is ReservableType {
  return type === 'ACCOMMODATION' || type === 'ACTIVITY';
}

/** Requester of a reservation (visible to themselves and administrators only). */
export interface RequesterSummary {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
}

export interface Reservation {
  id: number;
  status: ReservationStatus;
  listing: TargetSummary;
  requester: RequesterSummary;
  /** Arrival (accommodation) or the single date (activity). */
  startDate: string;
  /** Departure of an accommodation; always null for an activity. */
  endDate: string | null;
  guests: number;
  message: string | null;
  /** Note of the administrator who confirmed or rejected the request. */
  adminNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * `POST /api/reservations`. Start date between today (Morocco time) and one year ahead.
 * Accommodation: `endDate` required, 1 to 30 nights. Activity: `endDate` must be null.
 * Guests 1 to 20; message 1000 characters at most.
 */
export interface ReservationRequest {
  listingId: number;
  startDate: string;
  endDate: string | null;
  guests: number;
  message: string | null;
}

/** Business limits of `ReservationService` (mirrored client-side). */
export const RESERVATION_LIMITS = {
  maxNights: 30,
  maxDaysAhead: 365,
  minGuests: 1,
  maxGuests: 20,
  maxMessageLength: 1000,
  maxPendingPerUser: 10,
} as const;
