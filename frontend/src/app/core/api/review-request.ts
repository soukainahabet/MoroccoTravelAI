/** Body of `POST /api/reviews` (with the target) and `PUT /api/reviews/{id}` (`CreateReviewRequest`, `UpdateReviewRequest`). */
export interface ReviewRequest {
  /** 1 to 5 */
  rating: number;
  /** 2000 characters at most. */
  comment: string | null;
}

export const REVIEW_COMMENT_MAX_LENGTH = 2000;
