/** Test data builders for reservation, favourite and notification specs (not used by the application). */
import { Favorite } from '../../core/api/favorite';
import { TargetSummary, TargetType } from '../../core/api/itinerary';
import { AppNotification } from '../../core/api/notification';
import { Reservation } from '../../core/api/reservation';
import { Review } from '../../core/api/review';

export function targetSummary(type: TargetType, id: number, overrides: Partial<TargetSummary> = {}): TargetSummary {
  return {
    type,
    id,
    name: `Élément ${id}`,
    city: 'Marrakech',
    region: 'Marrakech-Safi',
    imageUrl: null,
    destinationId: type === 'DESTINATION' ? id : 2,
    latitude: null,
    longitude: null,
    price: null,
    priceUnit: null,
    ...overrides,
  };
}

export function reservation(id: number, overrides: Partial<Reservation> = {}): Reservation {
  return {
    id,
    status: 'PENDING',
    listing: targetSummary('ACCOMMODATION', 5, { name: 'Riad Yasmine' }),
    requester: { id: 1, email: 'amal@example.ma', firstName: 'Amal', lastName: 'Bennani' },
    startDate: '2027-03-12',
    endDate: '2027-03-14',
    guests: 2,
    message: null,
    adminNote: null,
    decidedAt: null,
    createdAt: '2026-12-10T10:00:00Z',
    updatedAt: '2026-12-10T10:00:00Z',
    ...overrides,
  };
}

export function favorite(id: number, target: TargetSummary, overrides: Partial<Favorite> = {}): Favorite {
  return { id, target, createdAt: '2026-12-10T10:00:00Z', ...overrides };
}

export function notification(id: number, overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id,
    type: 'RESERVATION_CONFIRMED',
    title: 'Réservation confirmée',
    message: 'Votre demande pour « Riad Yasmine » à partir du 2027-03-12 a été confirmée.',
    reservationId: 40,
    read: false,
    readAt: null,
    createdAt: '2026-12-15T09:30:00Z',
    ...overrides,
  };
}

export function review(id: number, target: TargetSummary, overrides: Partial<Review> = {}): Review {
  return {
    id,
    target,
    authorName: 'Amal B.',
    rating: 4,
    comment: 'Très bel endroit.',
    status: 'VISIBLE',
    mine: true,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}
