import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { AdminListingQuery, ListingRequest, ListingSummary, ListingType } from '../../../core/api/admin';
import { Accommodation, Activity, ListingStatus, Restaurant, TravelEvent } from '../../../core/api/listing';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { toHttpParams } from '../../../core/http/http-params';

/** Any listing in detail, as returned by `GET /api/{resource}/{id}`. */
export type AnyListing = Accommodation | Restaurant | Activity | TravelEvent;

/** REST resource of each listing type. */
export const LISTING_RESOURCES: Readonly<Record<ListingType, string>> = {
  ACCOMMODATION: 'accommodations',
  RESTAURANT: 'restaurants',
  ACTIVITY: 'activities',
  EVENT: 'events',
};

/** Listing type of a resource name (`accommodations` → `ACCOMMODATION`), null when unknown. */
export function listingTypeOf(resource: string | null | undefined): ListingType | null {
  const entry = Object.entries(LISTING_RESOURCES).find(([, r]) => r === resource);
  return entry ? (entry[0] as ListingType) : null;
}

/** Catalog administration: global view and status (`/api/admin/listings`), CRUD per type (`/api/{resource}`). */
@Injectable({ providedIn: 'root' })
export class AdminCatalogService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiBaseUrl;

  /** Every type and status; sort: id, name, type, status, createdAt, updatedAt. */
  list(query: AdminListingQuery, page: PageRequest): Observable<PageResponse<ListingSummary>> {
    return this.http.get<PageResponse<ListingSummary>>(`${this.apiUrl}/admin/listings`, {
      params: toHttpParams({ ...query, ...page }),
    });
  }

  /** Publish (`ACTIVE`) or deactivate (`INACTIVE`). */
  updateStatus(id: number, status: ListingStatus): Observable<ListingSummary> {
    return this.http.put<ListingSummary>(`${this.apiUrl}/admin/listings/${id}/status`, { status });
  }

  /** An administrator also reads inactive listings. */
  get<T extends AnyListing = AnyListing>(type: ListingType, id: number): Observable<T> {
    return this.http.get<T>(`${this.apiUrl}/${LISTING_RESOURCES[type]}/${id}`);
  }

  /** 201; 404 unknown destination; 409 name already used for this destination and type. */
  create<T extends AnyListing = AnyListing>(type: ListingType, request: ListingRequest): Observable<T> {
    return this.http.post<T>(`${this.apiUrl}/${LISTING_RESOURCES[type]}`, request);
  }

  /** Complete replacement. */
  update<T extends AnyListing = AnyListing>(type: ListingType, id: number, request: ListingRequest): Observable<T> {
    return this.http.put<T>(`${this.apiUrl}/${LISTING_RESOURCES[type]}/${id}`, request);
  }

  /** 204; 422 when reservation requests exist (deactivate instead). */
  delete(type: ListingType, id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${LISTING_RESOURCES[type]}/${id}`);
  }
}
