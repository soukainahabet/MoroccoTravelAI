/** Paginated list returned by the backend (`PageResponse` record). */
export interface PageResponse<T> {
  content: T[];
  /** Current page index, starting at 0. */
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

/** Pagination query parameters accepted by every list endpoint. */
export interface PageRequest {
  /** Page index, starting at 0. */
  page?: number;
  /** Page size, at most 100. */
  size?: number;
  /** `field,asc` or `field,desc`; allowed fields depend on the resource (otherwise 400). */
  sort?: string;
}
