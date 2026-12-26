import { TargetSummary, TargetType } from './itinerary';

/** Rating of a destination or listing (`RatingSummaryResponse` record). */
export interface RatingSummary {
  targetType: TargetType;
  targetId: number;
  /** Null when there is no visible review. */
  averageRating: number | null;
  reviewCount: number;
}

/** Sentiment of a review's comment, determined by the AI on the server (V13). */
export type ReviewSentiment = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';

export const REVIEW_SENTIMENTS: readonly ReviewSentiment[] = ['POSITIVE', 'NEUTRAL', 'NEGATIVE'];

export const REVIEW_SENTIMENT_LABELS: Readonly<Record<ReviewSentiment, string>> = {
  POSITIVE: 'Positif',
  NEUTRAL: 'Neutre',
  NEGATIVE: 'Négatif',
};

export function isReviewSentiment(value: unknown): value is ReviewSentiment {
  return typeof value === 'string' && (REVIEW_SENTIMENTS as readonly string[]).includes(value);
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
  /** Null (or absent) while not analysed yet, or when the review has no comment. */
  sentiment?: ReviewSentiment | null;
  /** True when the review belongs to the caller (only with a token). */
  mine: boolean;
  createdAt: string;
  updatedAt: string;
}
