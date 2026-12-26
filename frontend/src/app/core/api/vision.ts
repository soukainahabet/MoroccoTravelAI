/** Image formats accepted by `POST /api/vision/landmarks` (checked again by the server from the file's signature). */
export const LANDMARK_IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

/** Maximum image size accepted by the server (5 MB). */
export const LANDMARK_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** Active monument or cultural site of the catalog matched by the server (never an id proposed by the AI). */
export interface LandmarkCatalogMatch {
  listingId: number;
  name: string;
  destinationId: number;
  destinationName: string;
}

/** `LandmarkRecognitionResponse` record. The photo is not kept by the server. */
export interface LandmarkRecognition {
  /** `UNKNOWN`: confidence too low, landmark not identified or outside Morocco. */
  status: 'RECOGNIZED' | 'UNKNOWN';
  name: string | null;
  city: string | null;
  /** 0 to 1 */
  confidence: number;
  description: string | null;
  catalogMatch: LandmarkCatalogMatch | null;
  provider: string;
  model: string;
}
