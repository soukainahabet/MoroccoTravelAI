import { DESTINATION_CATEGORY_LABELS, DestinationCategory } from '../../core/api/destination-category';
import { Destination } from '../../core/api/destination';

/**
 * A point of the map: a destination with real GPS coordinates. Generic on purpose, so that other layers
 * (an itinerary's steps, a generated itinerary later) can reuse the map component.
 */
export interface MapPoint {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  /** Styling family of the marker: a destination category or a listing kind (`restaurant`, `activity`…). */
  category: DestinationCategory | string;
  /** Short text shown in the marker (step number of an itinerary). */
  badge?: string;
}

/** General view: the whole of Morocco (south-west, north-east corners). */
export const MOROCCO_BOUNDS: readonly [[number, number], [number, number]] = [
  [20.8, -17.1],
  [35.95, -1.0],
];

/** Only destinations with valid coordinates get a marker; nothing is guessed for the others. */
export function hasCoordinates(d: Destination): d is Destination & { latitude: number; longitude: number } {
  return (
    typeof d.latitude === 'number' &&
    typeof d.longitude === 'number' &&
    Number.isFinite(d.latitude) &&
    Number.isFinite(d.longitude) &&
    Math.abs(d.latitude) <= 90 &&
    Math.abs(d.longitude) <= 180
  );
}

/** Lowercase, without accents: "fès" matches "Fes". */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/** Destinations of a category (all when null) whose name, city or region contains the search term. */
export function filterDestinations(destinations: readonly Destination[], category: DestinationCategory | null, term: string): Destination[] {
  const needle = normalize(term);
  return destinations.filter(
    (d) =>
      (category === null || d.category === category) &&
      (needle === '' || [d.name, d.city, d.region].some((field) => normalize(field ?? '').includes(needle))),
  );
}

/** Categories actually present among the destinations, in the display order of the labels, with their counts. */
export function presentCategories(destinations: readonly Destination[]): { value: DestinationCategory; label: string; count: number }[] {
  const counts = new Map<DestinationCategory, number>();
  for (const d of destinations) counts.set(d.category, (counts.get(d.category) ?? 0) + 1);
  return (Object.keys(DESTINATION_CATEGORY_LABELS) as DestinationCategory[])
    .filter((value) => counts.has(value))
    .map((value) => ({ value, label: DESTINATION_CATEGORY_LABELS[value], count: counts.get(value)! }));
}

export function toMapPoint(d: Destination & { latitude: number; longitude: number }): MapPoint {
  return { id: d.id, name: d.name, latitude: d.latitude, longitude: d.longitude, category: d.category };
}
