import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';
import { safeReturnUrl } from '../../../core/auth/return-url';
import { errorMessage } from '../../../core/http/api-error';
import { AuthLayout } from '../ui/auth-layout';
import {
  applyServerErrors,
  controlError,
  focusFirstInvalid,
  matchingPasswords,
  PASSWORD_HINT,
  PASSWORD_PATTERN,
} from '../ui/form-errors';

/** Sign-up page `/auth/register` (`POST /api/auth/register`): the new account is signed in immediately. */
@Component({
  selector: 'mt-register',
  imports: [ReactiveFormsModule, RouterLink, AuthLayout],
  templateUrl: './register.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Register {
  readonly returnUrl = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      firstName: ['', [Validators.required, Validators.maxLength(100)]],
      lastName: ['', [Validators.required, Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
      password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72), Validators.pattern(PASSWORD_PATTERN)]],
      confirm: ['', [Validators.required]],
    },
    { validators: matchingPasswords('password', 'confirm') },
  );
  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly loginParams = computed(() => (this.returnUrl() ? { returnUrl: this.returnUrl() } : {}));
  protected readonly passwordHint = PASSWORD_HINT;
  protected readonly error = controlError;

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => focusFirstInvalid(this.host.nativeElement));
      return;
    }
    this.submitting.set(true);
    this.serverError.set(null);
    const { firstName, lastName, email, password } = this.form.getRawValue();
    this.auth.register({ firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim(), password }).subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl())),
      error: (error: unknown) => {
        this.submitting.set(false);
        if (error instanceof HttpErrorResponse && error.status === 409) {
          // Email already used: the message belongs to the email field.
          this.form.controls.email.setErrors({ server: errorMessage(error) });
          this.form.controls.email.markAsTouched();
        } else if (!applyServerErrors(this.form, error)) {
          this.serverError.set(errorMessage(error));
        }
        setTimeout(() => focusFirstInvalid(this.host.nativeElement));
      },
    });
  }
}
