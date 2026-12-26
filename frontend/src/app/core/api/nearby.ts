/** `GET /api/nearby` (`NearbyResponse` / `NearbyPlaceResponse` records). */
export type NearbyPlaceType = 'DESTINATION' | 'ACCOMMODATION' | 'RESTAURANT' | 'ACTIVITY' | 'EVENT';

export const NEARBY_PLACE_TYPES: readonly NearbyPlaceType[] = [
  'DESTINATION',
  'ACCOMMODATION',
  'RESTAURANT',
  'ACTIVITY',
  'EVENT',
];

export const NEARBY_TYPE_LABELS: Readonly<Record<NearbyPlaceType, string>> = {
  DESTINATION: 'Destinations et monuments',
  ACCOMMODATION: 'Hébergements',
  RESTAURANT: 'Restaurants',
  ACTIVITY: 'Activités',
  EVENT: 'Événements',
};

export interface NearbyPlace {
  type: NearbyPlaceType;
  id: number;
  name: string;
  /** Enum value of the place's own category (destination category, accommodation type…); null for restaurants. */
  category: string | null;
  /** Restaurants only. */
  cuisine: string | null;
  city: string;
  region: string;
  latitude: number;
  longitude: number;
  /** Exact great-circle distance from the (rounded) search position, computed by the server. */
  distanceMeters: number;
  imageUrl: string | null;
  /** Events only, `yyyy-MM-dd`. */
  startDate: string | null;
  endDate: string | null;
  /**
   * Stored price in MAD, null when unknown (always null for a destination): per night (accommodation), per person
   * (activity, event), average per person (restaurant).
   */
  price: number | null;
}

export interface NearbyResponse {
  /** Search position, rounded to 0.001°. */
  latitude: number;
  longitude: number;
  radiusKm: number;
  limit: number;
  /** Other places within the radius were not returned (limit reached). */
  truncated: boolean;
  places: NearbyPlace[];
}

export interface NearbyQuery {
  latitude: number;
  longitude: number;
  /** 1 to 50, default 10. */
  radiusKm?: number;
  /** 1 to 50, default 20. */
  limit?: number;
  /** Default: every type. */
  types?: readonly NearbyPlaceType[];
}
