import { ActivityCategory } from './listing';
import { ItineraryItemRequest, ItineraryRequest, MealType, TravelerProfile } from './itinerary';

/** AI travel assistant (`AssistantController`). The AI only proposes ACTIVE catalog listings, checked by the server. */

export type ListingKind = 'ACCOMMODATION' | 'RESTAURANT' | 'ACTIVITY' | 'EVENT';

/** `GET /api/assistant/status`: never contains a key. */
export interface AssistantStatus {
  available: boolean;
  provider: string;
  model: string;
  message: string;
}

/** `POST /api/assistant/plan`: destination, arrival date and 1 to 10 days are required. */
export interface AssistantPlanRequest {
  destinationId: number;
  startDate: string;
  days: number;
  travelerProfile: TravelerProfile | null;
  travelerCount: number | null;
  budget: number | null;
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
  /** Catalog price, null when not published. */
  unitPrice: number | null;
  priceUnit: 'PER_NIGHT' | 'PER_PERSON' | 'AVERAGE_PER_PERSON';
  /** Cost for the group computed by the server from catalog prices; null when the price is unknown. */
  estimatedCost: number | null;
}

export interface AssistantDay {
  dayNumber: number;
  date: string;
  title: string;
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
}

/** `POST /api/assistant/itineraries`: same rules as creating an itinerary and adding its steps, in one transaction. */
export interface AssistantSaveRequest {
  itinerary: ItineraryRequest;
  items: ItineraryItemRequest[];
}
