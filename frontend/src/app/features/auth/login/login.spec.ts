import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { environment } from '../../../../environments/environment';
import { authResponse } from '../../../core/auth/auth.testing';
import { AuthService } from '../../../core/auth/auth.service';
import Login from './login';
import Register from '../register/register';

@Component({ template: 'page' })
class Blank {}

const AUTH = `${environment.apiBaseUrl}/auth`;

describe('Login and Register pages', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const el = () => harness.routeNativeElement!;
  const type = (id: string, value: string) => {
    const input = el().querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    el().querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await harness.fixture.whenStable();
  };

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'auth/login', component: Login },
            { path: 'auth/register', component: Register },
            { path: '**', component: Blank },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('validates the fields before sending anything', async () => {
    await harness.navigateByUrl('/auth/login');
    await submit();
    expect(el().querySelector('#login-email-error')?.textContent).toContain('L’adresse e-mail est obligatoire.');
    expect(el().querySelector('#login-email')?.getAttribute('aria-invalid')).toBe('true');
    http.expectNone(`${AUTH}/login`);
  });

  it('signs in and returns to the requested page, with the reason shown first', async () => {
    await harness.navigateByUrl('/auth/login?returnUrl=%2Fitineraries%2F3&reason=required');
    expect(el().querySelector('[role="status"]')?.textContent).toContain('Connectez-vous pour accéder à cette page.');
    expect(el().querySelector('a[href^="/auth/register"]')?.getAttribute('href')).toBe('/auth/register?returnUrl=%2Fitineraries%2F3');

    type('login-email', ' amal@example.ma ');
    type('login-password', 'secret12');
    await submit();
    const req = http.expectOne(`${AUTH}/login`);
    expect(req.request.body).toEqual({ email: 'amal@example.ma', password: 'secret12' });
    req.flush(authResponse());
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/itineraries/3');
    expect(TestBed.inject(AuthService).isAuthenticated()).toBe(true);
  });

  it('shows the server message on wrong credentials and never follows an external returnUrl', async () => {
    await harness.navigateByUrl('/auth/login?returnUrl=https:%2F%2Fevil.example');
    type('login-email', 'amal@example.ma');
    type('login-password', 'wrong');
    await submit();
    http.expectOne(`${AUTH}/login`).flush({ status: 401, message: 'Email ou mot de passe incorrect' }, { status: 401, statusText: 'Unauthorized' });
    await harness.fixture.whenStable();
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('Email ou mot de passe incorrect');

    await submit();
    http.expectOne(`${AUTH}/login`).flush(authResponse());
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('registers with the backend password rules and puts the conflict on the email field', async () => {
    await harness.navigateByUrl('/auth/register');
    type('register-firstName', 'Amal');
    type('register-lastName', 'Bennani');
    type('register-email', 'amal@example.ma');
    type('register-password', 'motdepasse');
    type('register-confirm', 'autre');
    await submit();
    expect(el().querySelector('#register-password-error')?.textContent).toContain('au moins une lettre et un chiffre');
    expect(el().querySelector('#register-confirm-error')?.textContent).toContain('ne correspondent pas');
    http.expectNone(`${AUTH}/register`);

    type('register-password', 'motdepasse1');
    type('register-confirm', 'motdepasse1');
    await submit();
    const req = http.expectOne(`${AUTH}/register`);
    expect(req.request.body).toEqual({ firstName: 'Amal', lastName: 'Bennani', email: 'amal@example.ma', password: 'motdepasse1' });
    req.flush({ status: 409, message: 'Un compte existe déjà avec cet email' }, { status: 409, statusText: 'Conflict' });
    await harness.fixture.whenStable();
    expect(el().querySelector('#register-email-error')?.textContent).toContain('Un compte existe déjà avec cet email');

    // The server message stays until the address is changed.
    await submit();
    http.expectNone(`${AUTH}/register`);
    type('register-email', 'amal.b@example.ma');
    await submit();
    http.expectOne(`${AUTH}/register`).flush(authResponse(), { status: 201, statusText: 'Created' });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/');
  });
});
