import { TargetSummary } from './itinerary';

/** A favourite destination or listing of the signed-in user (`FavoriteResponse` record). */
export interface Favorite {
  id: number;
  target: TargetSummary;
  createdAt: string;
}

/** `POST /api/users/me/favorites`: exactly one of the two targets (409 when already a favourite). */
export type FavoriteRequest = { destinationId: number } | { listingId: number };
