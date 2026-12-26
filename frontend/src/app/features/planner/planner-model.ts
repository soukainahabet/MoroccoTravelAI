import { BudgetAmounts, Itinerary, ItineraryItem, TargetSummary } from '../../core/api/itinerary';
import { stepOf, StepMeta } from './planner-meta';

export interface PlannedStep {
  item: ItineraryItem;
  meta: StepMeta;
  notes: string;
  /** Cost for the group computed by the server, null when the price is not published or the element is not priced. */
  cost: number | null;
  /** True when the element normally has a price that the catalog does not give. */
  priceUnknown: boolean;
  /** Accommodation: nights the server attributes to this step (rule "nights = days − 1"). */
  nights: number | null;
  /** Published price converted by the server into the budget currency (per night or per person). */
  unitPrice: number | null;
  /** Straight-line distance from the previous located step of the day, in km. */
  distanceKm: number | null;
}

export interface PlannedDay {
  /** 1-based; 0 for the steps without date. */
  index: number;
  date: string | null;
  steps: PlannedStep[];
  /** Spending of the day estimated by the server ("À planifier" for day 0); null when not provided. */
  estimated: BudgetAmounts | null;
  /** Planned share of the budget for the day; null without budget (and for day 0). */
  planned: BudgetAmounts | null;
  /** Spending of the day above its planned share. */
  over: boolean;
  /** Steps of the day whose price is not published. */
  unknownPrices: number;
}

/** Short description of the unit of a published price. */
export function priceUnitLabel(target: TargetSummary): string | null {
  if (target.price === null || target.price === undefined) return null;
  switch (target.type) {
    case 'ACCOMMODATION':
      return 'par nuit';
    case 'RESTAURANT':
      return 'prix moyen par personne';
    case 'ACTIVITY':
      return 'par personne (dès)';
    case 'EVENT':
      return 'par personne';
    default:
      return null;
  }
}

/** True when the element publishes its coordinates. */
export function isLocated(target: TargetSummary): target is TargetSummary & { latitude: number; longitude: number } {
  return typeof target.latitude === 'number' && typeof target.longitude === 'number';
}

/** Great-circle distance in km (no route nor transport data in the backend: "à vol d'oiseau"). */
export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Every date of the trip, start and end included (empty without dates). */
export function tripDates(start: string | null, end: string | null): string[] {
  if (!start || !end || end < start) return [];
  const dates: string[] = [];
  const day = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (day <= last && dates.length < 366) {
    dates.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return dates;
}

export function addDays(iso: string, days: number): string {
  const day = new Date(`${iso}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/**
 * Steps grouped by day of the trip, in the itinerary order, with distances; steps without date go to day 0
 * ("à planifier"). Costs and day amounts come from the server (`budgetBreakdown`, `estimatedCost`): nothing is
 * computed here.
 */
export function planDays(itinerary: Itinerary): PlannedDay[] {
  const dates = tripDates(itinerary.startDate, itinerary.endDate);
  const budget = itinerary.budgetBreakdown ?? null;
  const days: PlannedDay[] = dates.map((date, i) => {
    const amounts = budget?.daily.find((d) => d.date === date) ?? null;
    return {
      index: i + 1,
      date,
      steps: [],
      estimated: amounts?.estimated ?? null,
      planned: amounts?.planned ?? null,
      over: amounts?.over ?? false,
      unknownPrices: 0,
    };
  });
  const unplanned: PlannedDay = {
    index: 0,
    date: null,
    steps: [],
    estimated: budget?.unscheduled ?? null,
    planned: null,
    over: false,
    unknownPrices: 0,
  };
  const sorted = [...itinerary.items].sort((a, b) => a.position - b.position);
  for (const item of sorted) {
    const { meta: stepMeta, text } = stepOf(item);
    const priceUnknown = item.priceUnknown ?? false;
    const day = days.find((d) => d.date === item.visitDate) ?? unplanned;
    day.steps.push({
      item,
      meta: stepMeta,
      notes: text,
      cost: item.estimatedCost ?? null,
      priceUnknown,
      nights: item.nightsCounted ?? null,
      unitPrice: item.unitPrice ?? null,
      distanceKm: null,
    });
    if (priceUnknown) day.unknownPrices++;
  }
  for (const day of [...days, unplanned]) {
    let previous: { latitude: number; longitude: number } | null = null;
    for (const step of day.steps) {
      const target = step.item.target;
      if (isLocated(target)) {
        if (previous) step.distanceKm = distanceKm(previous, target);
        previous = target;
      }
    }
  }
  return unplanned.steps.length ? [...days, unplanned] : days;
}

/**
 * New complete order: steps sorted by day, then by time within the day (steps without time keep their place
 * after the timed ones of their day), then by current position. Pure helper: since P1.c.4.c.2 the planner never
 * applies it (the order of the steps is the user's only, changed by the ↑/↓ buttons).
 */
export function chronologicalOrder(items: readonly ItineraryItem[]): number[] {
  return [...items]
    .map((item) => ({ item, time: stepOf(item).meta.time }))
    .sort((a, b) => {
      const da = a.item.visitDate ?? '9999-12-31';
      const db = b.item.visitDate ?? '9999-12-31';
      if (da !== db) return da < db ? -1 : 1;
      if (a.time && b.time && a.time !== b.time) return a.time < b.time ? -1 : 1;
      if (a.time && !b.time) return -1;
      if (!a.time && b.time) return 1;
      return a.item.position - b.item.position;
    })
    .map(({ item }) => item.id);
}
