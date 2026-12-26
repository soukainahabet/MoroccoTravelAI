import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { LandmarkRecognition } from '../../../core/api/vision';

/** Landmark recognition from a photo (`/api/vision/landmarks`, signed-in users). The AI key stays on the server. */
@Injectable({ providedIn: 'root' })
export class LandmarkService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/vision/landmarks`;

  /**
   * Sends the photo as `multipart/form-data` (field `image`); the browser sets the content type and boundary.
   * 413 (more than 5 MB), 415 (not JPEG/PNG/WebP), 429 (quota) or 503 (AI unavailable) otherwise.
   */
  recognize(image: File): Observable<LandmarkRecognition> {
    const body = new FormData();
    body.append('image', image, image.name);
    return this.http.post<LandmarkRecognition>(this.url, body);
  }
}
