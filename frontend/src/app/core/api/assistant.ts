import { ActivityCategory } from './listing';
import { BudgetBreakdown, CurrencyCode, ItineraryItemRequest, ItineraryRequest, MealType, Standing, TravelerProfile, TravelTheme } from './itinerary';

/** AI travel assistant (`AssistantController`). The AI only proposes ACTIVE catalog listings, checked by the server. */

export type ListingKind = 'ACCOMMODATION' | 'RESTAURANT' | 'ACTIVITY' | 'EVENT';

/** `GET /api/assistant/status`: never contains a key. */
export interface AssistantStatus {
  available: boolean;
  provider: string;
  model: string;
  message: string;
}

/** `POST /api/assistant/plan`: destination, arrival date and 1 to 14 days are required; per-user quota (429). */
export interface AssistantPlanRequest {
  destinationId: number;
  startDate: string;
  days: number;
  travelerProfile: TravelerProfile | null;
  travelerCount: number | null;
  /** Amount in `currency`; the server converts it to MAD at the current rate (cap checked after conversion). */
  budget: number | null;
  /** Absent or null: MAD (requests made before currencies). The client never sends a rate. */
  currency?: CurrencyCode | null;
  /** Optional: guides the AI without excluding any listing; kept in `parameters` and saved with the itinerary. */
  theme?: TravelTheme | null;
  /** Optional accommodation standing, same rules as `theme`. */
  standing?: Standing | null;
  preferences: ActivityCategory[];
  /** Free wishes or answers to the assistant's questions, 1000 characters at most. */
  message: string | null;
}

export interface AssistantStep {
  listingId: number;
  type: ListingKind;
  name: string;
  imageUrl: string | null;
  /** `HH:mm` or `HH:mm:ss`. */
  startTime: string | null;
  durationMinutes: number | null;
  mealType: MealType | null;
  note: string | null;
  /** Catalog price converted to the plan currency, null when not published. */
  unitPrice: number | null;
  priceUnit: 'PER_NIGHT' | 'PER_PERSON' | 'AVERAGE_PER_PERSON';
  /** Cost for the group computed by the server from catalog prices; null when the price is unknown. */
  estimatedCost: number | null;
  /** Accommodation: nights paid at this step (same rule as a saved itinerary); null for other types. */
  nightsCounted: number | null;
}

/** Non-blocking quality check of the programme, reported by the server (nothing is removed). */
export interface AssistantIssue {
  code: 'MISSING_DAY' | 'EMPTY_DAY' | 'UNCOVERED_NIGHTS' | 'DUPLICATE_ACTIVITY';
  /** Day concerned, null when the issue spans several days. */
  dayNumber: number | null;
  message: string;
}

/**
 * Non-blocking information computed by the server on every answer (catalog limits, unavailable or unverifiable
 * preferences). Independent of `warnings`, `issues` and `complete`; never saved with the itinerary.
 */
export interface AssistantAdvisory {
  code: string;
  message: string;
}

export interface AssistantDay {
  dayNumber: number;
  date: string;
  title: string;
  /** Estimated spending of the day, computed by the server (a night counts on the day it starts). */
  estimatedCost: number;
  steps: AssistantStep[];
}

export interface AssistantPlan {
  status: 'PLAN' | 'NEEDS_INFO';
  questions: string[];
  summary: string;
  rationale: string;
  destination: { id: number; name: string; city: string; region: string };
  startDate: string;
  endDate: string;
  travelerCount: number;
  budget: number | null;
  estimatedTotal: number;
  costComplete: boolean;
  /** Null when no budget was given. */
  withinBudget: boolean | null;
  days: AssistantDay[];
  warnings: string[];
  provider: string;
  model: string;
  /** Parameters actually used for this plan: reused to re-check and to save it, whatever the form says now. */
  parameters: AssistantPlanRequest;
  /** Same budget as the saved itinerary (40/30/30, nights, days), in `currency`; null for NEEDS_INFO. */
  budgetBreakdown: BudgetBreakdown | null;
  /** False when `issues` is not empty (incomplete programme) or when this is not a plan. */
  complete: boolean;
  issues: AssistantIssue[];
  /** Currency of every amount of the plan (the request's, MAD by default). */
  currency: CurrencyCode;
  /** Rate used for the whole plan: 1 MAD = `exchangeRate` `currency`; null for MAD, like its date and source. */
  exchangeRate: number | null;
  exchangeRateDate: string | null;
  exchangeRateSource: string | null;
  /** Always sent by the current server (empty when nothing to report); optional for an older server: read `?? []`. */
  advisories?: AssistantAdvisory[];
}

/** `POST /api/assistant/estimate`: a plan edited by the traveller, re-checked by the server without calling the AI. */
export interface AssistantEstimateRequest {
  parameters: AssistantPlanRequest;
  summary: string;
  rationale: string;
  days: {
    dayNumber: number;
    title: string;
    steps: {
      listingId: number;
      startTime: string | null;
      durationMinutes: number | null;
      mealType: MealType | null;
      note: string | null;
    }[];
  }[];
}

/** `POST /api/assistant/itineraries`: same rules as creating an itinerary and adding its steps, in one transaction. */
export interface AssistantSaveRequest {
  itinerary: ItineraryRequest;
  items: ItineraryItemRequest[];
}
