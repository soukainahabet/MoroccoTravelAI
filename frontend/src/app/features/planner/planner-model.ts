import { Itinerary, ItineraryItem, TargetSummary } from '../../core/api/itinerary';
import { stepOf, StepMeta, TripMeta } from './planner-meta';

export interface PlannedStep {
  item: ItineraryItem;
  meta: StepMeta;
  notes: string;
  /** Estimated cost for the group, null when the price is not published or the element is not priced. */
  cost: number | null;
  /** True when the element normally has a price that the catalog does not give. */
  priceUnknown: boolean;
  /** Straight-line distance from the previous located step of the day, in km. */
  distanceKm: number | null;
}

export interface PlannedDay {
  /** 1-based; 0 for the steps without date. */
  index: number;
  date: string | null;
  steps: PlannedStep[];
  /** Sum of the known costs. */
  total: number;
  unknownPrices: number;
}

/**
 * Cost of a step for the group, from the price published in the catalog (`TargetSummary.price`): a price per
 * person is multiplied by the number of travellers, a price per night counts one night; a destination has no
 * price. `unknown` when a listing does not publish its price.
 */
export function stepCost(target: TargetSummary, travellers: number): { cost: number | null; unknown: boolean } {
  if (target.type === 'DESTINATION') return { cost: null, unknown: false };
  if (target.price === null || target.price === undefined) return { cost: null, unknown: true };
  return { cost: target.priceUnit === 'PER_NIGHT' ? target.price : target.price * travellers, unknown: false };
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
 * Steps grouped by day of the trip, in the itinerary order, with costs and distances; steps without date go
 * to day 0 ("à planifier").
 */
export function planDays(itinerary: Itinerary, meta: TripMeta): PlannedDay[] {
  const dates = tripDates(itinerary.startDate, itinerary.endDate);
  const days: PlannedDay[] = dates.map((date, i) => ({ index: i + 1, date, steps: [], total: 0, unknownPrices: 0 }));
  const unplanned: PlannedDay = { index: 0, date: null, steps: [], total: 0, unknownPrices: 0 };
  const sorted = [...itinerary.items].sort((a, b) => a.position - b.position);
  for (const item of sorted) {
    const { meta: stepMeta, text } = stepOf(item);
    const { cost, unknown } = stepCost(item.target, meta.travellers);
    const day = days.find((d) => d.date === item.visitDate) ?? unplanned;
    day.steps.push({ item, meta: stepMeta, notes: text, cost, priceUnknown: unknown, distanceKm: null });
    if (cost !== null) day.total += cost;
    if (unknown) day.unknownPrices++;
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
 * after the timed ones of their day), then by current position. Used after an add or a change of time.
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
