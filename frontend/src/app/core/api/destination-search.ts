import { DestinationCategory } from './destination-category';

/**
 * Filters of `GET /api/destinations/search` (DestinationController / DestinationSpecifications), combined with AND.
 * The frontend `/destinations` URL uses the same query parameter names, so they can be passed through as-is.
 */
export interface DestinationSearchQuery {
  /** Partial, case-insensitive match on the destination name ("marr" finds "Marrakech"). Free text. */
  name?: string;
  /** Exact, case-insensitive match on the city. Only for known values, never free text. */
  city?: string;
  /** Exact, case-insensitive match on the region (e.g. "Marrakech-Safi"). */
  region?: string;
  /** Exact category; an unknown value is rejected with 400. */
  category?: DestinationCategory;
}
