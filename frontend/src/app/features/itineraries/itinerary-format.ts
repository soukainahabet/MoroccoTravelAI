import { formatDay, formatPeriod } from '../catalog/shared/catalog-format';

/** "du 3 avril au 7 avril 2027", "à partir du 3 avril 2027", "jusqu'au 7 avril 2027" or "Dates libres". */
export function itineraryPeriod(start: string | null, end: string | null): string {
  if (start && end) {
    return formatPeriod(start, end);
  }
  if (start) return `à partir du ${formatDay(start)}`;
  if (end) return `jusqu’au ${formatDay(end)}`;
  return 'Dates libres';
}

/** Number of days of a dated itinerary (both ends included), null otherwise. */
export function itineraryDays(start: string | null, end: string | null): number | null {
  if (!start || !end) return null;
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
  return days > 0 ? days : null;
}

/** Positive integer id from a route param, null otherwise (no request is sent for an invalid id). */
export function parseId(raw: string | null | undefined): number | null {
  return raw && /^[1-9]\d{0,17}$/.test(raw) ? Number(raw) : null;
}
