import { TargetSummary, TargetType } from './itinerary';

/** Rating of a destination or listing (`RatingSummaryResponse` record). */
export interface RatingSummary {
  targetType: TargetType;
  targetId: number;
  /** Null when there is no visible review. */
  averageRating: number | null;
  reviewCount: number;
}

/** A visible review (`ReviewResponse` record); public lists only contain `VISIBLE` reviews. */
export interface Review {
  id: number;
  target: TargetSummary;
  authorName: string;
  /** 1 to 5 */
  rating: number;
  comment: string | null;
  status: 'VISIBLE' | 'HIDDEN';
  /** True when the review belongs to the caller (only with a token). */
  mine: boolean;
  createdAt: string;
  updatedAt: string;
}
