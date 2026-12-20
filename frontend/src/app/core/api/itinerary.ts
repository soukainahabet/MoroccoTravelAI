import { ActivityCategory } from './listing';

/** Itineraries of the signed-in user (`ItineraryController` records). Dates are ISO `yyyy-MM-dd`. */

/** Exact kind of the element a step, a favourite, a review or a reservation targets (`TargetType`). */
export type TargetType = 'DESTINATION' | 'ACCOMMODATION' | 'RESTAURANT' | 'ACTIVITY' | 'EVENT';

/** Unit of a published price: per person (activity, event, restaurant average) or per night (accommodation). */
export type PriceUnit = 'PER_PERSON' | 'PER_NIGHT';

/** `TargetSummary`: the destination or listing of a step (for a listing, city and region are its destination's). */
export interface TargetSummary {
  type: TargetType;
  id: number;
  name: string;
  city: string | null;
  region: string | null;
  imageUrl: string | null;
  /** The destination itself, or the listing's destination. */
  destinationId: number | null;
  /** Coordinates of the element itself, null when not published. */
  latitude: number | null;
  longitude: number | null;
  /** Published price of a listing, null when not given and always null for a destination. */
  price: number | null;
  priceUnit: PriceUnit | null;
}

export type TravelerProfile = 'SOLO' | 'COUPLE' | 'FAMILY' | 'FRIENDS';
export type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER';

export interface ItineraryItem {
  id: number;
  position: number;
  target: TargetSummary;
  visitDate: string | null;
  /** `HH:mm` or `HH:mm:ss` as sent by the API; null when no time is set. */
  startTime: string | null;
  durationMinutes: number | null;
  /** Restaurants only. */
  mealType: MealType | null;
  notes: string | null;
}

/** Fields common to the list entries and the detailed itinerary. A non-null profile marks a planner trip. */
interface ItineraryBase {
  id: number;
  title: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  travelerProfile: TravelerProfile | null;
  travelerCount: number | null;
  /** Total budget in MAD for the whole group. */
  budget: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ItinerarySummary extends ItineraryBase {
  mainDestinationId: number | null;
}

export interface Itinerary extends ItineraryBase {
  mainDestination: { id: number; name: string; city: string; region: string } | null;
  preferences: ActivityCategory[];
  items: ItineraryItem[];
}

/**
 * Title: required, 150 characters at most; description: 2000 at most; end date not before start date.
 * The planner fields are optional; a PUT replaces everything, so an absent field is cleared.
 */
export interface ItineraryRequest {
  title: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  travelerProfile?: TravelerProfile | null;
  /** 1 to 20; implied by SOLO (1) and COUPLE (2). */
  travelerCount?: number | null;
  budget?: number | null;
  mainDestinationId?: number | null;
  preferences?: ActivityCategory[];
}

/** Exactly one of `destinationId` / `listingId`. Visit date within the itinerary dates; duration 1 to 1440. */
export interface ItineraryItemRequest {
  destinationId: number | null;
  listingId: number | null;
  visitDate: string | null;
  /** `HH:mm` */
  startTime?: string | null;
  durationMinutes: number | null;
  /** Restaurants only (400 otherwise). */
  mealType?: MealType | null;
  notes: string | null;
}
