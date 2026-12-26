import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { ChangePasswordRequest, UpdateProfileRequest, User } from '../../../core/api/auth';

/** The signed-in user's own account (`/api/users/me`, authenticated). */
@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/users/me`;

  me(): Observable<User> {
    return this.http.get<User>(this.baseUrl);
  }

  updateProfile(request: UpdateProfileRequest): Observable<User> {
    return this.http.put<User>(this.baseUrl, request);
  }

  /** 204; the server then closes every session of the account, this one included. */
  changePassword(request: ChangePasswordRequest): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/password`, request);
  }
}
