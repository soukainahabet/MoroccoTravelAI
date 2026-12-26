import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { Itinerary, ItineraryItemRequest, ItineraryRequest, ItinerarySummary } from '../../../core/api/itinerary';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { toHttpParams } from '../../../core/http/http-params';

/** CRUD of the signed-in user's itineraries and of their steps (`/api/itineraries`, authenticated). */
@Injectable({ providedIn: 'root' })
export class ItineraryService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/itineraries`;

  list(page: PageRequest): Observable<PageResponse<ItinerarySummary>> {
    return this.http.get<PageResponse<ItinerarySummary>>(this.baseUrl, { params: toHttpParams({ ...page }) });
  }

  get(id: number): Observable<Itinerary> {
    return this.http.get<Itinerary>(`${this.baseUrl}/${id}`);
  }

  create(request: ItineraryRequest): Observable<Itinerary> {
    return this.http.post<Itinerary>(this.baseUrl, request);
  }

  update(id: number, request: ItineraryRequest): Observable<Itinerary> {
    return this.http.put<Itinerary>(`${this.baseUrl}/${id}`, request);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  /** The step is added at the end; the updated itinerary is returned. */
  addItem(id: number, request: ItineraryItemRequest): Observable<Itinerary> {
    return this.http.post<Itinerary>(`${this.baseUrl}/${id}/items`, request);
  }

  updateItem(id: number, itemId: number, request: ItineraryItemRequest): Observable<Itinerary> {
    return this.http.put<Itinerary>(`${this.baseUrl}/${id}/items/${itemId}`, request);
  }

  removeItem(id: number, itemId: number): Observable<Itinerary> {
    return this.http.delete<Itinerary>(`${this.baseUrl}/${id}/items/${itemId}`);
  }

  /** Complete new order: every step exactly once. */
  reorder(id: number, itemIds: number[]): Observable<Itinerary> {
    return this.http.put<Itinerary>(`${this.baseUrl}/${id}/items/order`, { itemIds });
  }
}
