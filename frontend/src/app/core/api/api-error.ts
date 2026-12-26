/**
 * Body of every error response from the backend (`ApiError` record, see backend docs/ENDPOINTS.md).
 * Messages are in French.
 */
export interface ApiError {
  /** ISO-8601 instant. */
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  /** Validation errors only (400): field name → message. Omitted when empty. */
  fieldErrors?: Record<string, string>;
}
