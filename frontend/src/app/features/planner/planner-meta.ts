import { CurrencyCode, Itinerary, ItineraryItem, ItineraryRequest, ItinerarySummary, MealType, Standing, TargetType, TravelerProfile, TravelTheme as ApiTravelTheme } from '../../core/api/itinerary';
import { ActivityCategory, ACTIVITY_CATEGORY_LABELS } from '../../core/api/listing';

/**
 * Travel planner data of an itinerary and of its steps.
 *
 * Since migration V11 the backend stores them in typed fields (`travelerProfile`, `travelerCount`, `budget`,
 * `mainDestination`, `preferences`; per step `startTime`, `mealType`). Before V11 the frontend kept them in the
 * text, in a versioned block: `[mt-planner]{json}` at the end of the description, `[mt]{json}` + line break at the
 * start of the step notes. V11 copied the valid blocks into the new columns without changing the texts, so:
 * - reading: the typed fields win; the legacy block is only a fallback, and is never shown to the user;
 * - writing: typed fields only, and the free text without its block (the block disappears at the next save).
 * Everything that knows the legacy format is in this file.
 */

export type TravellerProfile = TravelerProfile;
export type Meal = MealType;

export const PROFILE_LABELS: Readonly<Record<TravellerProfile, string>> = {
  SOLO: 'Seul(e)',
  COUPLE: 'En couple',
  FAMILY: 'En famille',
  FRIENDS: 'Entre amis',
};

/** Currencies offered for a trip; the catalog prices stay in MAD, the server converts them. */
/**
 * Preventive limit of a typed budget, in the selected currency (planner and assistant). The server decides: it
 * checks its own cap after conversion to MAD.
 */
export const BUDGET_INPUT_MAX = 10_000_000;

export const CURRENCY_LABELS: Readonly<Record<CurrencyCode, string>> = {
  MAD: 'Dirham marocain (MAD)',
  EUR: 'Euro (EUR)',
  USD: 'Dollar américain (USD)',
  GBP: 'Livre sterling (GBP)',
  SAR: 'Riyal saoudien (SAR)',
  AED: 'Dirham des Émirats (AED)',
};

/**
 * Trip themes of the API (`TravelTheme` of `core/api/itinerary`, not the homepage themes), in the server's order.
 * Same labels as the server's advisories (`AssistantAdvisories.label`): checked by a test.
 */
export const THEME_LABELS: Readonly<Record<ApiTravelTheme, string>> = {
  COMPLETE_EXPERIENCE: 'Expérience complète',
  HISTORY_HERITAGE: 'Histoire et patrimoine',
  CULINARY_SAFARI: 'Safari culinaire',
  CULTURE_CRAFT: 'Culture et artisanat',
  NATURE_HIKING: 'Nature et randonnée',
  SAHARA_DESERT: 'Sahara et désert',
  LUXURY_SPA: 'Luxe et spa',
};

/** Accommodation standings of the API (`Standing`), in the server's order. */
export const STANDING_LABELS: Readonly<Record<Standing, string>> = {
  STANDARD: 'Standard',
  LUXURY_RIAD: 'Riad de luxe',
};

/** Travellers implied by a profile; family and friends choose their number. */
export const PROFILE_TRAVELLERS: Readonly<Record<TravellerProfile, number | null>> = { SOLO: 1, COUPLE: 2, FAMILY: null, FRIENDS: null };

/** Preferences: the activity categories of the catalog (used to suggest real activities). */
export type Preference = Exclude<ActivityCategory, 'OTHER'>;
export const PREFERENCE_LABELS: Readonly<Record<Preference, string>> = (() => {
  const { OTHER: _other, ...rest } = ACTIVITY_CATEGORY_LABELS;
  return rest;
})();

export interface TripMeta {
  profile: TravellerProfile;
  travellers: number;
  /** Total budget in MAD, null when not given. */
  budget: number | null;
  destinationId: number | null;
  preferences: Preference[];
}

/** Kind of element of a step, from the exact type of its target. */
export type StepKind = 'destination' | 'accommodation' | 'restaurant' | 'activity' | 'event';

export const MEAL_LABELS: Readonly<Record<Meal, string>> = { BREAKFAST: 'Petit-déjeuner', LUNCH: 'Déjeuner', DINNER: 'Dîner' };
export const MEAL_TIMES: Readonly<Record<Meal, string>> = { BREAKFAST: '08:30', LUNCH: '12:30', DINNER: '20:00' };

export interface StepMeta {
  kind: StepKind;
  /** `HH:mm`, null when no time is set. */
  time: string | null;
  /** Restaurants only. */
  meal: Meal | null;
}

const TRIP_MARK = '[mt-planner]';
const STEP_MARK = '[mt]';
export const DESCRIPTION_MAX = 2000;
export const NOTES_MAX = 1000;

const PROFILES = Object.keys(PROFILE_LABELS) as TravellerProfile[];
const PREFERENCES = Object.keys(PREFERENCE_LABELS) as Preference[];
const MEALS = Object.keys(MEAL_LABELS) as Meal[];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const KIND_OF_TYPE: Readonly<Record<TargetType, StepKind>> = {
  DESTINATION: 'destination',
  ACCOMMODATION: 'accommodation',
  RESTAURANT: 'restaurant',
  ACTIVITY: 'activity',
  EVENT: 'event',
};

export function kindOfTarget(type: TargetType): StepKind {
  return KIND_OF_TYPE[type];
}

// ---------- Trip ----------

/** Free text and planner data of an itinerary; `meta` is null for an ordinary itinerary. */
export function tripOf(itinerary: ItinerarySummary | Itinerary): { text: string; meta: TripMeta | null } {
  const legacy = readLegacyTrip(itinerary.description);
  const profile = itinerary.travelerProfile;
  if (!profile) return legacy;
  const destinationId = 'mainDestinationId' in itinerary ? itinerary.mainDestinationId : (itinerary.mainDestination?.id ?? null);
  const preferences = 'preferences' in itinerary ? itinerary.preferences : (legacy.meta?.preferences ?? []);
  return {
    text: legacy.text,
    meta: {
      profile,
      travellers: itinerary.travelerCount ?? PROFILE_TRAVELLERS[profile] ?? 1,
      budget: itinerary.budget,
      destinationId,
      preferences: preferences.filter((p): p is Preference => PREFERENCES.includes(p as Preference)),
    },
  };
}

/** Planner fields of a create or update request (all null for an ordinary itinerary). */
export function tripFields(meta: TripMeta | null): Required<Pick<ItineraryRequest, 'travelerProfile' | 'travelerCount' | 'budget' | 'mainDestinationId' | 'preferences'>> {
  return {
    travelerProfile: meta?.profile ?? null,
    travelerCount: meta?.travellers ?? null,
    budget: meta?.budget ?? null,
    mainDestinationId: meta?.destinationId ?? null,
    preferences: meta?.preferences ?? [],
  };
}

/** Legacy `[mt-planner]` block (before V11). */
export function readLegacyTrip(description: string | null | undefined): { text: string; meta: TripMeta | null } {
  const raw = description ?? '';
  const at = raw.lastIndexOf(TRIP_MARK);
  if (at < 0) return { text: raw, meta: null };
  try {
    const data = JSON.parse(raw.slice(at + TRIP_MARK.length)) as Record<string, unknown>;
    if (data['v'] !== 1 || !PROFILES.includes(data['p'] as TravellerProfile)) return { text: raw, meta: null };
    const travellers = Number(data['n']);
    const budget = data['b'] === null || data['b'] === undefined ? null : Number(data['b']);
    const destinationId = data['d'] === null || data['d'] === undefined ? null : Number(data['d']);
    return {
      text: raw.slice(0, at).trimEnd(),
      meta: {
        profile: data['p'] as TravellerProfile,
        travellers: Number.isInteger(travellers) && travellers >= 1 && travellers <= 20 ? travellers : 1,
        budget: budget !== null && Number.isFinite(budget) && budget >= 0 ? budget : null,
        destinationId: destinationId !== null && Number.isInteger(destinationId) && destinationId > 0 ? destinationId : null,
        preferences: Array.isArray(data['pr']) ? (data['pr'] as unknown[]).filter((x): x is Preference => PREFERENCES.includes(x as Preference)) : [],
      },
    };
  } catch {
    return { text: raw, meta: null };
  }
}

// ---------- Step ----------

/** Free notes and planner data of a step. */
export function stepOf(item: ItineraryItem): { text: string; meta: StepMeta } {
  const legacy = readLegacyStep(item.notes);
  const kind = kindOfTarget(item.target.type);
  const typedTime = item.startTime ? item.startTime.slice(0, 5) : null;
  const meal = item.mealType ?? legacy.meta.meal;
  return {
    text: legacy.text,
    meta: {
      kind,
      time: typedTime && TIME.test(typedTime) ? typedTime : legacy.meta.time,
      meal: kind === 'restaurant' ? meal : null,
    },
  };
}

/** Legacy `[mt]` block (before V11); the kind it also stored now comes from the target type. */
export function readLegacyStep(notes: string | null | undefined): { text: string; meta: { time: string | null; meal: Meal | null } } {
  const raw = notes ?? '';
  const empty = { time: null, meal: null };
  if (!raw.startsWith(STEP_MARK)) return { text: raw, meta: empty };
  const end = raw.indexOf('\n');
  const json = end < 0 ? raw.slice(STEP_MARK.length) : raw.slice(STEP_MARK.length, end);
  try {
    const data = JSON.parse(json) as Record<string, unknown>;
    return {
      text: end < 0 ? '' : raw.slice(end + 1),
      meta: {
        time: typeof data['t'] === 'string' && TIME.test(data['t']) ? data['t'] : null,
        meal: MEALS.includes(data['m'] as Meal) ? (data['m'] as Meal) : null,
      },
    };
  } catch {
    return { text: raw, meta: empty };
  }
}

/** Free text of a description, without any legacy block (for the ordinary itinerary pages). */
export function visibleDescription(description: string | null | undefined): string {
  return readLegacyTrip(description).text;
}

/** Free text of step notes, without any legacy block. */
export function visibleNotes(notes: string | null | undefined): string {
  return readLegacyStep(notes).text;
}
