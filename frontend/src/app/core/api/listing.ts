/**
 * Tourist catalog listings (`AccommodationResponse`, `RestaurantResponse`, `ActivityResponse` records).
 * Public reads only return `ACTIVE` listings. Prices are in Moroccan dirhams (MAD).
 */

export type ListingStatus = 'ACTIVE' | 'INACTIVE';

/** Destination embedded in a listing (`DestinationSummary` record). */
export interface DestinationSummary {
  id: number;
  name: string;
  city: string;
  region: string;
}

interface ListingBase {
  id: number;
  destination: DestinationSummary;
  name: string;
  description: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  imageUrl: string | null;
  status: ListingStatus;
  createdAt: string;
  updatedAt: string;
}

export type AccommodationType = 'HOTEL' | 'RIAD' | 'GUEST_HOUSE' | 'HOSTEL' | 'DESERT_CAMP' | 'APARTMENT' | 'OTHER';

export const ACCOMMODATION_TYPE_LABELS: Readonly<Record<AccommodationType, string>> = {
  HOTEL: 'Hôtel',
  RIAD: 'Riad',
  GUEST_HOUSE: "Maison d'hôtes",
  HOSTEL: 'Auberge',
  DESERT_CAMP: 'Camp du désert',
  APARTMENT: 'Appartement',
  OTHER: 'Autre',
};

export function isAccommodationType(value: unknown): value is AccommodationType {
  return typeof value === 'string' && Object.hasOwn(ACCOMMODATION_TYPE_LABELS, value);
}

export interface Accommodation extends ListingBase {
  accommodationType: AccommodationType;
  /** 1 to 5, null when unrated. */
  starRating: number | null;
  pricePerNight: number | null;
  /** `HH:mm:ss` */
  checkInTime: string | null;
  checkOutTime: string | null;
}

export type PriceRange = 'BUDGET' | 'MODERATE' | 'EXPENSIVE' | 'LUXURY';

export const PRICE_RANGE_LABELS: Readonly<Record<PriceRange, string>> = {
  BUDGET: 'Petit budget',
  MODERATE: 'Prix moyens',
  EXPENSIVE: 'Haut de gamme',
  LUXURY: 'Luxe',
};

export type DayOfWeek = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';

export interface OpeningHours {
  dayOfWeek: DayOfWeek;
  /** `HH:mm:ss` */
  opensAt: string;
  closesAt: string;
}

export interface Restaurant extends ListingBase {
  cuisine: string | null;
  priceRange: PriceRange | null;
  averagePrice: number | null;
  openingHours: OpeningHours[];
}

export type ActivityCategory =
  | 'EXCURSION'
  | 'GUIDED_TOUR'
  | 'ADVENTURE'
  | 'CULTURAL_SITE'
  | 'MONUMENT'
  | 'MUSEUM'
  | 'NATURE'
  | 'WELLNESS'
  | 'WORKSHOP'
  | 'OTHER';

export const ACTIVITY_CATEGORY_LABELS: Readonly<Record<ActivityCategory, string>> = {
  EXCURSION: 'Excursion',
  GUIDED_TOUR: 'Visite guidée',
  ADVENTURE: 'Aventure',
  CULTURAL_SITE: 'Site culturel',
  MONUMENT: 'Monument',
  MUSEUM: 'Musée',
  NATURE: 'Nature',
  WELLNESS: 'Bien-être',
  WORKSHOP: 'Atelier',
  OTHER: 'Autre',
};

export interface Activity extends ListingBase {
  activityCategory: ActivityCategory;
  durationMinutes: number | null;
  price: number | null;
}

/** Filters shared by the four catalog endpoints (those of the listing's destination). */
export interface ListingQuery {
  destinationId?: number;
  /** Partial match. */
  name?: string;
  city?: string;
  region?: string;
  /** Visitors only ever get ACTIVE listings; an ADMIN gets every status unless this is set. */
  status?: ListingStatus;
}

/** Filters of `GET /api/accommodations` (AccommodationController), combined with AND. */
export interface AccommodationQuery extends ListingQuery {
  accommodationType?: AccommodationType;
  /** Minimum star rating (unrated accommodations are left out). */
  minStars?: number;
  /** Maximum price per night, in MAD. */
  maxPrice?: number;
}

export function isPriceRange(value: unknown): value is PriceRange {
  return typeof value === 'string' && Object.hasOwn(PRICE_RANGE_LABELS, value);
}

export function isActivityCategory(value: unknown): value is ActivityCategory {
  return typeof value === 'string' && Object.hasOwn(ACTIVITY_CATEGORY_LABELS, value);
}

/** Filters of `GET /api/restaurants`. */
export interface RestaurantQuery extends ListingQuery {
  priceRange?: PriceRange;
  /** Partial match on the cuisine ("maroc" finds "Marocaine"). */
  cuisine?: string;
}

/** Filters of `GET /api/activities`. */
export interface ActivityQuery extends ListingQuery {
  activityCategory?: ActivityCategory;
  /** Maximum price, in MAD. */
  maxPrice?: number;
}

export type EventCategory = 'FESTIVAL' | 'MOUSSEM' | 'CONCERT' | 'EXHIBITION' | 'SPORT' | 'FAIR' | 'OTHER';

export const EVENT_CATEGORY_LABELS: Readonly<Record<EventCategory, string>> = {
  FESTIVAL: 'Festival',
  MOUSSEM: 'Moussem',
  CONCERT: 'Concert',
  EXHIBITION: 'Exposition',
  SPORT: 'Sport',
  FAIR: 'Foire',
  OTHER: 'Autre',
};

export function isEventCategory(value: unknown): value is EventCategory {
  return typeof value === 'string' && Object.hasOwn(EVENT_CATEGORY_LABELS, value);
}

/** `EventResponse` record. Dates are calendar days (`yyyy-MM-dd`), in Morocco. */
export interface TravelEvent extends ListingBase {
  eventCategory: EventCategory;
  startDate: string;
  endDate: string;
  /** `HH:mm:ss`, null when not announced. */
  startTime: string | null;
  price: number | null;
}

/** Filters of `GET /api/events`: `from` / `to` keep the events overlapping the period (400 if `to` < `from`). */
export interface EventQuery extends ListingQuery {
  eventCategory?: EventCategory;
  /** `yyyy-MM-dd` */
  from?: string;
  to?: string;
}

