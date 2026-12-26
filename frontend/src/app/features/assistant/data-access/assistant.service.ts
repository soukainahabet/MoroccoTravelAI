import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { AssistantEstimateRequest, AssistantPlan, AssistantPlanRequest, AssistantSaveRequest, AssistantStatus } from '../../../core/api/assistant';
import { Itinerary } from '../../../core/api/itinerary';

/** AI travel assistant (`/api/assistant`, signed-in users). The provider key stays on the server. */
@Injectable({ providedIn: 'root' })
export class AssistantService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/assistant`;

  status(): Observable<AssistantStatus> {
    return this.http.get<AssistantStatus>(`${this.baseUrl}/status`);
  }

  /** Plan checked by the server against the real catalog; 503 when the AI is not configured or unavailable. */
  plan(request: AssistantPlanRequest): Observable<AssistantPlan> {
    return this.http.post<AssistantPlan>(`${this.baseUrl}/plan`, request);
  }

  /** Re-checks an edited plan (budget, quality checks) without calling the AI; no quota. */
  estimate(request: AssistantEstimateRequest): Observable<AssistantPlan> {
    return this.http.post<AssistantPlan>(`${this.baseUrl}/estimate`, request);
  }

  /** Saves the (possibly edited) plan as an itinerary, atomically. */
  save(request: AssistantSaveRequest): Observable<Itinerary> {
    return this.http.post<Itinerary>(`${this.baseUrl}/itineraries`, request);
  }
}
