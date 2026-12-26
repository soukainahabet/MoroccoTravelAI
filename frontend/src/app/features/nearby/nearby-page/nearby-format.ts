import { DESTINATION_CATEGORY_LABELS, DestinationCategory } from '../../../core/api/destination-category';
import {
  ACCOMMODATION_TYPE_LABELS,
  AccommodationType,
  ACTIVITY_CATEGORY_LABELS,
  ActivityCategory,
  EVENT_CATEGORY_LABELS,
  EventCategory,
} from '../../../core/api/listing';
import { NearbyPlace, NearbyPlaceType } from '../../../core/api/nearby';
import { formatAmount } from '../../catalog/shared/catalog-format';
import { MapPoint } from '../../map/map-data';

/** Radius choices offered to the user (km), within the API bounds 1–50. */
export const RADIUS_OPTIONS: readonly number[] = [1, 5, 10, 25, 50];
export const DEFAULT_RADIUS_KM = 10;
/** Precision of the position sent for nearby places: 0.001° (~100 m). */
export const NEARBY_POSITION_DECIMALS = 3;

const DETAIL_PATHS: Readonly<Record<NearbyPlaceType, string>> = {
  DESTINATION: '/destinations',
  ACCOMMODATION: '/catalog/accommodations',
  RESTAURANT: '/catalog/restaurants',
  ACTIVITY: '/catalog/activities',
  EVENT: '/catalog/events',
};

/** Route of the place's existing detail page. */
export function detailLink(place: Pick<NearbyPlace, 'type' | 'id'>): string {
  return `${DETAIL_PATHS[place.type]}/${place.id}`;
}

/**
 * One mixed list of every type (destinations, monuments, accommodations, restaurants, activities, events), nearest
 * first: ordered by distance only, never grouped or ordered by type or category. Places at the same distance are
 * ordered by name, then id. A place listed twice (same type and id) is kept once.
 */
export function sortedByDistance(places: readonly NearbyPlace[]): NearbyPlace[] {
  const seen = new Set<string>();
  const unique = places.filter((place) => {
    const key = `${place.type}-${place.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique.sort(
    (a, b) =>
      a.distanceMeters - b.distanceMeters ||
      a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }) ||
      a.id - b.id,
  );
}

const KM_FORMAT = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/** "40 m", "850 m", "3,2 km", "12 km". */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  const km = meters / 1000;
  return `${km < 10 ? KM_FORMAT.format(Math.round(km * 10) / 10) : Math.round(km)} km`;
}

/** Label of the place's own category (e.g. "Riad", "Festival"); the cuisine for a restaurant. */
export function categoryLabel(place: Pick<NearbyPlace, 'type' | 'category' | 'cuisine'>): string | null {
  const category = place.category;
  switch (place.type) {
    case 'DESTINATION':
      return category ? (DESTINATION_CATEGORY_LABELS[category as DestinationCategory] ?? null) : null;
    case 'ACCOMMODATION':
      return category ? (ACCOMMODATION_TYPE_LABELS[category as AccommodationType] ?? null) : null;
    case 'ACTIVITY':
      return category ? (ACTIVITY_CATEGORY_LABELS[category as ActivityCategory] ?? null) : null;
    case 'EVENT':
      return category ? (EVENT_CATEGORY_LABELS[category as EventCategory] ?? null) : null;
    case 'RESTAURANT':
      return place.cuisine?.trim() || null;
  }
}

/**
 * Map markers built from the very list shown to the user (same order): the marker id is the place's index, unique
 * across types (a destination and a restaurant may share a database id). Destinations keep their category colour,
 * services get their type colour.
 */
export function toMapPoints(places: readonly NearbyPlace[]): MapPoint[] {
  return places.map((place, index) => ({
    id: index,
    name: place.name,
    latitude: place.latitude,
    longitude: place.longitude,
    category: place.type === 'DESTINATION' ? (place.category ?? 'other') : place.type.toLowerCase(),
  }));
}

// ---------- Services around a landmark ("Réserver à proximité") ----------

/** Categories of services offered around a landmark, in tab order. */
export type NearbyServiceType = Exclude<NearbyPlaceType, 'DESTINATION'>;

export const NEARBY_SERVICE_TYPES: readonly NearbyServiceType[] = ['ACCOMMODATION', 'RESTAURANT', 'ACTIVITY', 'EVENT'];

/** Radius choices around a landmark (km): walking distance first. */
export const LANDMARK_RADIUS_OPTIONS: readonly number[] = [1, 2, 5, 10];
export const DEFAULT_LANDMARK_RADIUS_KM = 2;
/** Results asked per category (API maximum). */
export const LANDMARK_RESULTS_LIMIT = 50;

/** Same mean Earth radius as the server (`NearbyService.EARTH_RADIUS_METERS`). */
const EARTH_RADIUS_METERS = 6_371_008.8;

/** Great-circle distance (Haversine), in meters. */
export function distanceBetween(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): number {
  const rad = Math.PI / 180;
  const deltaLat = (to.latitude - from.latitude) * rad;
  const deltaLon = (to.longitude - from.longitude) * rad;
  const h =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(from.latitude * rad) * Math.cos(to.latitude * rad) * Math.sin(deltaLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/**
 * Places of the API around a landmark, ready to display: valid coordinates only, one entry per place (type + id),
 * distance recomputed from the landmark's exact position (the server measures from a position rounded to 0.001°),
 * within the radius, nearest first.
 */
export function placesAroundLandmark(
  landmark: { latitude: number; longitude: number },
  places: readonly NearbyPlace[],
  radiusKm: number,
): NearbyPlace[] {
  const seen = new Set<string>();
  const result: NearbyPlace[] = [];
  for (const place of places) {
    const key = `${place.type}-${place.id}`;
    if (seen.has(key) || !isFiniteNumber(place.latitude) || !isFiniteNumber(place.longitude)) continue;
    if (Math.abs(place.latitude) > 90 || Math.abs(place.longitude) > 180) continue;
    seen.add(key);
    const distanceMeters = Math.round(distanceBetween(landmark, place));
    if (distanceMeters <= radiusKm * 1000) result.push({ ...place, distanceMeters });
  }
  return result.sort(
    (a, b) => a.distanceMeters - b.distanceMeters || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }),
  );
}

const PRICE_UNITS: Readonly<Record<NearbyServiceType, string>> = {
  ACCOMMODATION: ' / nuit',
  RESTAURANT: ' / pers. en moyenne',
  ACTIVITY: ' / pers.',
  EVENT: ' / pers.',
};

/** "dès 850 MAD / nuit", "120 MAD / pers."; null when the price is unknown (never invented). */
export function priceLabel(place: Pick<NearbyPlace, 'type' | 'price'>): string | null {
  if (place.type === 'DESTINATION' || !isFiniteNumber(place.price) || place.price < 0) return null;
  const amount = formatAmount(place.price);
  if (!amount) return null;
  return `${place.type === 'ACCOMMODATION' ? 'dès ' : ''}${amount}${PRICE_UNITS[place.type]}`;
}

/** Finite latitude and longitude within their ranges: required to search around a place. */
export function hasValidPosition(place: { latitude: unknown; longitude: unknown }): boolean {
  const { latitude, longitude } = place;
  return (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  );
}
