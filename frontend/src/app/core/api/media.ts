/** A photo or video attached to a destination or a listing (`MediaResponse` record). URLs only, no upload. */
export interface Media {
  id: number;
  mediaType: 'IMAGE' | 'VIDEO';
  /** Not guaranteed to be reachable. */
  url: string;
  caption: string | null;
  /** Display order, ascending. */
  position: number;
  createdAt: string;
  updatedAt: string;
}
