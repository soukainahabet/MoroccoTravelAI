/**
 * Administration API (role ADMIN): admin views and write requests of the backend records
 * (`AdminListingController`, `AdminUserController`, `AdminReviewController`, `AdminReservationController`,
 * destination / catalog / media write endpoints). Prices are in MAD.
 */
import { DestinationCategory } from './destination-category';
import { TargetSummary } from './itinerary';
import {
  AccommodationType,
  ActivityCategory,
  DayOfWeek,
  DestinationSummary,
  EventCategory,
  ListingStatus,
  PriceRange,
} from './listing';

/** `ListingType` enum: the four kinds of tourist listings. */
export type ListingType = 'ACCOMMODATION' | 'RESTAURANT' | 'ACTIVITY' | 'EVENT';

export const LISTING_TYPES: readonly ListingType[] = ['ACCOMMODATION', 'RESTAURANT', 'ACTIVITY', 'EVENT'];

export const LISTING_TYPE_LABELS: Readonly<Record<ListingType, string>> = {
  ACCOMMODATION: 'Hébergement',
  RESTAURANT: 'Restaurant',
  ACTIVITY: 'Activité',
  EVENT: 'Événement',
};

export const LISTING_TYPE_PLURALS: Readonly<Record<ListingType, string>> = {
  ACCOMMODATION: 'Hébergements',
  RESTAURANT: 'Restaurants',
  ACTIVITY: 'Activités',
  EVENT: 'Événements',
};

export const LISTING_STATUS_LABELS: Readonly<Record<ListingStatus, string>> = {
  ACTIVE: 'Publié',
  INACTIVE: 'Désactivé',
};

export function isListingType(value: unknown): value is ListingType {
  return typeof value === 'string' && Object.hasOwn(LISTING_TYPE_LABELS, value);
}

export function isListingStatus(value: unknown): value is ListingStatus {
  return value === 'ACTIVE' || value === 'INACTIVE';
}

/** `ListingSummaryResponse`: admin view of the catalog, all types and statuses. */
export interface ListingSummary {
  id: number;
  type: ListingType;
  name: string;
  destination: DestinationSummary;
  imageUrl: string | null;
  status: ListingStatus;
  createdAt: string;
  updatedAt: string;
}

/** Filters of `GET /api/admin/listings` (sort: id, name, type, status, createdAt, updatedAt). */
export interface AdminListingQuery {
  type?: ListingType;
  status?: ListingStatus;
  destinationId?: number;
}

/** `CreateDestinationRequest` / `UpdateDestinationRequest` (same fields; PUT replaces everything). */
export interface DestinationRequest {
  /** Required, 150 characters at most. */
  name: string;
  /** Required, 5000 characters at most. */
  description: string;
  /** Required, 100 characters at most. */
  city: string;
  /** Required, 100 characters at most. */
  region: string;
  category: DestinationCategory;
  /** Valid URL, 500 characters at most. */
  imageUrl: string | null;
  /** -90 to 90. */
  latitude: number | null;
  /** -180 to 180. */
  longitude: number | null;
}

/** Common fields of the listing write requests (`ListingPayload`). PUT replaces everything. */
export interface ListingRequestBase {
  destinationId: number;
  /** Required, 150 characters at most (unique per destination and type, otherwise 409). */
  name: string;
  /** Required, 5000 characters at most. */
  description: string;
  /** 255 characters at most. */
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  /** http(s) URL, 500 characters at most. */
  imageUrl: string | null;
  /** ACTIVE on creation when absent, unchanged on update when absent. */
  status: ListingStatus | null;
}

export interface AccommodationRequest extends ListingRequestBase {
  accommodationType: AccommodationType;
  /** 1 to 5. */
  starRating: number | null;
  /** ≥ 0, 8 digits and 2 decimals at most. */
  pricePerNight: number | null;
  /** `HH:mm` */
  checkInTime: string | null;
  checkOutTime: string | null;
}

/** `OpeningHoursRequest`: a closing time before the opening time means after midnight. */
export interface OpeningHoursRequest {
  dayOfWeek: DayOfWeek;
  /** `HH:mm` */
  opensAt: string;
  closesAt: string;
}

export interface RestaurantRequest extends ListingRequestBase {
  /** 100 characters at most. */
  cuisine: string | null;
  priceRange: PriceRange | null;
  averagePrice: number | null;
  /** 28 slots at most; empty = unknown. */
  openingHours: OpeningHoursRequest[];
}

export interface ActivityRequest extends ListingRequestBase {
  activityCategory: ActivityCategory;
  /** 1 to 10080 minutes. */
  durationMinutes: number | null;
  price: number | null;
}

export interface EventRequest extends ListingRequestBase {
  eventCategory: EventCategory;
  /** `yyyy-MM-dd`, required; end ≥ start. */
  startDate: string;
  endDate: string;
  /** `HH:mm` */
  startTime: string | null;
  price: number | null;
}

export type ListingRequest = AccommodationRequest | RestaurantRequest | ActivityRequest | EventRequest;

/** `MediaRequest`: URL only, no upload. Absent position: added last (kept on update). 50 media per target. */
export interface MediaRequest {
  mediaType: 'IMAGE' | 'VIDEO';
  /** Required http(s) URL, 500 characters at most. */
  url: string;
  /** 255 characters at most. */
  caption: string | null;
  /** 0 to 999. */
  position: number | null;
}

/** Target of a media: a destination or a listing. */
export interface MediaTarget {
  kind: 'destination' | 'listing';
  id: number;
}

export type ReviewStatus = 'VISIBLE' | 'HIDDEN';

export const REVIEW_STATUS_LABELS: Readonly<Record<ReviewStatus, string>> = {
  VISIBLE: 'Visible',
  HIDDEN: 'Masqué',
};

export function isReviewStatus(value: unknown): value is ReviewStatus {
  return value === 'VISIBLE' || value === 'HIDDEN';
}

export type ReservationStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';

export const RESERVATION_STATUSES: readonly ReservationStatus[] = ['PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED'];

export const RESERVATION_STATUS_LABELS: Readonly<Record<ReservationStatus, string>> = {
  PENDING: 'En attente',
  CONFIRMED: 'Confirmée',
  REJECTED: 'Refusée',
  CANCELLED: 'Annulée',
};

export function isReservationStatus(value: unknown): value is ReservationStatus {
  return typeof value === 'string' && Object.hasOwn(RESERVATION_STATUS_LABELS, value);
}

/** `RequesterSummary`: author of a reservation request. */
export interface Requester {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
}

/** `ReservationResponse`, as seen by an administrator. */
export interface AdminReservation {
  id: number;
  status: ReservationStatus;
  listing: TargetSummary;
  requester: Requester;
  /** `yyyy-MM-dd` */
  startDate: string;
  /** Null for an activity (single day). */
  endDate: string | null;
  guests: number;
  message: string | null;
  adminNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Body of `POST /api/admin/reservations/{id}/confirm|reject` (optional): note sent to the requester. */
export interface ReservationDecision {
  /** 1000 characters at most. */
  adminNote: string | null;
}
