import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { authResponse, user } from '../../../core/auth/auth.testing';
import { AuthService } from '../../../core/auth/auth.service';
import { readRefreshToken } from '../../../core/auth/token-storage';
import Profile from './profile';

@Component({ template: '' })
class Blank {}

const ME = `${environment.apiBaseUrl}/users/me`;

describe('Profile', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let auth: AuthService;

  const el = () => harness.routeNativeElement!;
  const type = (id: string, value: string) => {
    const input = el().querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = async (form: number) => {
    el().querySelectorAll('form')[form].querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await harness.fixture.whenStable();
  };

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'account', component: Profile },
          { path: '**', component: Blank },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    const done = firstValueFrom(auth.login({ email: 'a', password: 'b' }));
    http.expectOne(`${environment.apiBaseUrl}/auth/login`).flush(authResponse());
    await done;
    harness = await RouterTestingHarness.create('/account');
    http.expectOne(ME).flush(user({ lastName: 'Alaoui' }));
    await harness.fixture.whenStable();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('shows the up-to-date account', () => {
    expect(el().querySelector('h1')?.textContent).toContain('Amal Alaoui');
    expect(el().querySelector<HTMLInputElement>('#account-lastName')?.value).toBe('Alaoui');
    expect(el().textContent).toContain('amal@example.ma');
  });

  it('saves the name and updates the session user', async () => {
    type('account-firstName', ' Amale ');
    await harness.fixture.whenStable();
    await submit(0);
    const req = http.expectOne(ME);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ firstName: 'Amale', lastName: 'Alaoui' });
    req.flush(user({ firstName: 'Amale', lastName: 'Alaoui' }));
    await harness.fixture.whenStable();
    expect(el().querySelector('[role="status"]')?.textContent).toContain('Vos informations ont été enregistrées.');
    expect(auth.user()?.firstName).toBe('Amale');
  });

  it('changes the password, then asks to sign in again', async () => {
    type('account-currentPassword', 'ancien123');
    type('account-newPassword', 'nouveau123');
    type('account-confirm', 'nouveau123');
    await submit(1);
    const req = http.expectOne(`${ME}/password`);
    expect(req.request.body).toEqual({ currentPassword: 'ancien123', newPassword: 'nouveau123' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await harness.fixture.whenStable();
    expect(auth.isAuthenticated()).toBe(false);
    expect(readRefreshToken()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/auth/login?reason=password-changed&returnUrl=%2Faccount');
  });

  it('puts a wrong current password on its field', async () => {
    type('account-currentPassword', 'faux1234');
    type('account-newPassword', 'nouveau123');
    type('account-confirm', 'nouveau123');
    await submit(1);
    http.expectOne(`${ME}/password`).flush({ status: 400, message: 'Le mot de passe actuel est incorrect' }, { status: 400, statusText: 'Bad Request' });
    await harness.fixture.whenStable();
    expect(el().querySelector('#account-currentPassword-error')?.textContent).toContain('Le mot de passe actuel est incorrect');
    expect(auth.isAuthenticated()).toBe(true);
  });

  it('signs out', async () => {
    [...el().querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Se déconnecter')!.click();
    http.expectOne(`${environment.apiBaseUrl}/auth/logout`).flush(null, { status: 204, statusText: 'No Content' });
    await harness.fixture.whenStable();
    expect(auth.isAuthenticated()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/');
  });
});
