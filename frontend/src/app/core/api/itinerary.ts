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

/** Currency of an itinerary (`CurrencyCode`); budgets are stored in MAD, the catalog prices are in MAD. */
export type CurrencyCode = 'MAD' | 'EUR' | 'USD' | 'GBP' | 'SAR' | 'AED';

/** Accommodation standing of the trip (V12, `Standing`): stored with the itinerary and used by the AI assistant. */
export type Standing = 'STANDARD' | 'LUXURY_RIAD';

/** Theme of the trip (V12, `TravelTheme`): stored with the itinerary and used by the AI assistant. */
export type TravelTheme =
  | 'COMPLETE_EXPERIENCE'
  | 'HISTORY_HERITAGE'
  | 'CULINARY_SAFARI'
  | 'CULTURE_CRAFT'
  | 'NATURE_HIKING'
  | 'SAHARA_DESERT'
  | 'LUXURY_SPA';

/** Optional secondary destination of the trip, in visiting order (V12, `ItineraryStopResponse`). */
export interface ItineraryStop {
  position: number;
  destination: { id: number; name: string; city: string; region: string };
}

/** Budget envelopes (`BudgetCategory`): accommodation 40 %, food 30 %, transport and visits 30 %. */
export type BudgetCategory = 'ACCOMMODATION' | 'FOOD' | 'TRANSPORT_AND_VISITS';

/** Amounts per envelope in the budget currency, to the cent; `total` is their exact sum (`BudgetAmounts`). */
export interface BudgetAmounts {
  accommodation: number;
  food: number;
  transportAndVisits: number;
  total: number;
}

/** One envelope: planned share (null without budget), estimated spending, remaining (negative = overrun). */
export interface BudgetEnvelope {
  category: BudgetCategory;
  sharePercent: number;
  planned: number | null;
  estimated: number;
  remaining: number | null;
  over: boolean;
  /** The envelope holds the transport provision, which is never estimated (no transport data in the catalog). */
  includesTransportProvision: boolean;
}

/** One day of the trip: planned share of each envelope (null without budget) and estimated spending of the day. */
export interface BudgetDay {
  dayNumber: number;
  date: string;
  planned: BudgetAmounts | null;
  estimated: BudgetAmounts;
  over: boolean;
}

/**
 * Budget computed by the server (`BudgetBreakdownResponse`), in `currency` (the itinerary currency once its rate is
 * frozen, else MAD): the frontend only displays it, it never converts nor adds amounts.
 * `complete` false: some prices are not published, `remaining` is then an upper bound.
 */
export interface BudgetBreakdown {
  currency: string;
  budget: number | null;
  estimatedSpent: number;
  remaining: number | null;
  overBudget: boolean;
  complete: boolean;
  unknownPriceCount: number;
  travelers: number;
  dayCount: number | null;
  nightCount: number | null;
  dailyAverage: number | null;
  envelopes: BudgetEnvelope[];
  daily: BudgetDay[];
  /** Spending of the steps without date ("À planifier"), null when there is none. */
  unscheduled: BudgetAmounts | null;
  warnings: string[];
}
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
  /** Cost computed by the server: envelope (null for a destination). */
  costCategory?: BudgetCategory | null;
  /** Cost for the group in the budget currency; null when the price is not published, or for a destination. */
  estimatedCost?: number | null;
  /** Published price converted into the budget currency (per night or per person); `estimatedCost` = it × quantity. */
  unitPrice?: number | null;
  /** Accommodation only: nights attributed to this step. */
  nightsCounted?: number | null;
  priceUnknown?: boolean;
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
  /** Total budget in MAD for the whole group (stored value). */
  budget: number | null;
  /** Currency chosen for the trip; null = MAD. */
  currency?: CurrencyCode | null;
  /** Null when not chosen. Optional here: sent by the server, absent from older test data. */
  standing?: Standing | null;
  theme?: TravelTheme | null;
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
  /** The budget in `budgetCurrency`, the currency of every amount of the budget and of the steps. */
  budgetAmount?: number | null;
  budgetCurrency?: CurrencyCode | null;
  /** Frozen rate of the trip currency: 1 MAD = `exchangeRate` units, published on `exchangeRateDate`. */
  exchangeRate?: number | null;
  exchangeRateDate?: string | null;
  exchangeRateSource?: string | null;
  /** Budget computed by the server at every response (nothing is stored). */
  budgetBreakdown?: BudgetBreakdown | null;
  /** Secondary destinations, in order (empty when none). */
  stops?: ItineraryStop[];
}

/**
 * Title: required, 150 characters at most; description: 2000 at most; end date not before start date; with both
 * dates, 1 to 14 days ({@link MAX_TRIP_DAYS}; a longer trip saved before keeps its dates).
 * The V11 planner fields are optional; a PUT replaces them, so an absent one is cleared. The V12 fields (`currency`,
 * `standing`, `theme`, `stopDestinationIds`) are three-state: absent = kept, null = cleared (`[]` clears the stops).
 */
export interface ItineraryRequest {
  title: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  travelerProfile?: TravelerProfile | null;
  /** 1 to 20; implied by SOLO (1) and COUPLE (2). */
  travelerCount?: number | null;
  /** Amount in `currency` (absent or null: MAD); the server converts it to MAD with the trip's frozen rate. */
  budget?: number | null;
  /** Absent: kept; null: cleared (MAD). A new currency freezes the rate of the day (503 if none is available). */
  currency?: CurrencyCode | null;
  mainDestinationId?: number | null;
  preferences?: ActivityCategory[];
  /** Absent: kept; null: cleared. Always sent by the planner form (pre-filled when editing); not by the itineraries form. */
  standing?: Standing | null;
  /** Absent: kept; null: cleared. Always sent by the planner form (pre-filled when editing); not by the itineraries form. */
  theme?: TravelTheme | null;
  /**
   * Secondary destinations in order (10 at most, without the main one). Absent or null: kept; `[]`: all removed.
   * Always sent by the planner form (pre-filled when editing); not by the itineraries form.
   */
  stopDestinationIds?: number[] | null;
}

/** Longest trip, arrival and departure included: same limit as the server (`TripLimits.MAX_DAYS`). */
export const MAX_TRIP_DAYS = 14;

/** Most secondary destinations of a trip (server `ItineraryService.MAX_STOPS`, `@Size(max = 10)`). */
export const MAX_TRIP_STOPS = 10;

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
