import { DestinationCategory } from './destination-category';

/** A destination as returned by the backend (`DestinationResponse` record), field for field. */
export interface Destination {
  id: number;
  name: string;
  description: string;
  city: string;
  region: string;
  category: DestinationCategory;
  /** Optional; not guaranteed to be an http(s) URL nor to be reachable. */
  imageUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  /** ISO-8601 instant. */
  createdAt: string;
  /** ISO-8601 instant. */
  updatedAt: string;
}
