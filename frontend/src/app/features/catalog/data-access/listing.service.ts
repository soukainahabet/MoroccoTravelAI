import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import {
  Accommodation,
  AccommodationQuery,
  Activity,
  ActivityQuery,
  EventQuery,
  ListingQuery,
  Restaurant,
  RestaurantQuery,
  TravelEvent,
} from '../../../core/api/listing';
import { Media } from '../../../core/api/media';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { toHttpParams } from '../../../core/http/http-params';

/** Read access to the public tourist catalog (`GET /api/{type}`; only `ACTIVE` listings are returned). */
@Injectable({ providedIn: 'root' })
export class ListingService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  accommodations(query: AccommodationQuery, page: PageRequest): Observable<PageResponse<Accommodation>> {
    return this.list<Accommodation>('accommodations', query, page);
  }

  /** One active accommodation; 404 when it does not exist or is inactive. */
  accommodation(id: number): Observable<Accommodation> {
    return this.http.get<Accommodation>(`${this.baseUrl}/accommodations/${id}`);
  }

  /** Photos and videos of any listing (`GET /api/listings/{id}/media`), in their display order. */
  media(listingId: number): Observable<Media[]> {
    return this.http.get<Media[]>(`${this.baseUrl}/listings/${listingId}/media`);
  }

  restaurants(query: RestaurantQuery, page: PageRequest): Observable<PageResponse<Restaurant>> {
    return this.list<Restaurant>('restaurants', query, page);
  }

  restaurant(id: number): Observable<Restaurant> {
    return this.http.get<Restaurant>(`${this.baseUrl}/restaurants/${id}`);
  }

  activities(query: ActivityQuery, page: PageRequest): Observable<PageResponse<Activity>> {
    return this.list<Activity>('activities', query, page);
  }

  activity(id: number): Observable<Activity> {
    return this.http.get<Activity>(`${this.baseUrl}/activities/${id}`);
  }

  /** Events overlapping `from`–`to` when given; default sort: start date. */
  events(query: EventQuery, page: PageRequest): Observable<PageResponse<TravelEvent>> {
    return this.list<TravelEvent>('events', query, page);
  }

  event(id: number): Observable<TravelEvent> {
    return this.http.get<TravelEvent>(`${this.baseUrl}/events/${id}`);
  }

  private list<T>(
    resource: string,
    query: ListingQuery | AccommodationQuery | RestaurantQuery | ActivityQuery | EventQuery,
    page: PageRequest,
  ): Observable<PageResponse<T>> {
    return this.http.get<PageResponse<T>>(`${this.baseUrl}/${resource}`, {
      params: toHttpParams({ ...query, ...page }),
    });
  }
}
