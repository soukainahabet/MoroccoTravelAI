import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { RoleName, User } from '../../../core/api/auth';
import { PageRequest, PageResponse } from '../../../core/api/page';
import { toHttpParams } from '../../../core/http/http-params';

/** Accounts administration (`/api/admin/users`). An administrator cannot remove its own ADMIN role nor disable itself (422). */
@Injectable({ providedIn: 'root' })
export class AdminUserService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/admin/users`;

  /** Sort: id, email, firstName, lastName, createdAt, updatedAt (default: email). */
  list(page: PageRequest): Observable<PageResponse<User>> {
    return this.http.get<PageResponse<User>>(this.baseUrl, { params: toHttpParams({ ...page }) });
  }

  get(id: number): Observable<User> {
    return this.http.get<User>(`${this.baseUrl}/${id}`);
  }

  /** Replaces every role (at least one). */
  updateRoles(id: number, roles: RoleName[]): Observable<User> {
    return this.http.put<User>(`${this.baseUrl}/${id}/roles`, { roles });
  }

  updateStatus(id: number, enabled: boolean): Observable<User> {
    return this.http.put<User>(`${this.baseUrl}/${id}/status`, { enabled });
  }
}
