import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';
import { safeReturnUrl } from '../../../core/auth/return-url';
import { errorMessage } from '../../../core/http/api-error';
import { AuthLayout } from '../ui/auth-layout';
import { controlError, focusFirstInvalid } from '../ui/form-errors';

const REASONS: Readonly<Record<string, string>> = {
  expired: 'Votre session a expiré. Connectez-vous à nouveau pour continuer.',
  required: 'Connectez-vous pour accéder à cette page.',
  'password-changed': 'Votre mot de passe a été modifié. Connectez-vous avec le nouveau mot de passe.',
};

/** Sign-in page `/auth/login` (`POST /api/auth/login`), then back to `returnUrl` (internal paths only). */
@Component({
  selector: 'mt-login',
  imports: [ReactiveFormsModule, RouterLink, AuthLayout],
  templateUrl: './login.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Login {
  /** Query params, bound by `withComponentInputBinding`. */
  readonly returnUrl = input<string>();
  readonly reason = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required]],
  });
  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly showPassword = signal(false);
  protected readonly notice = computed(() => REASONS[this.reason() ?? ''] ?? null);
  protected readonly registerParams = computed(() => (this.returnUrl() ? { returnUrl: this.returnUrl() } : {}));
  protected readonly error = controlError;

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => focusFirstInvalid(this.host.nativeElement));
      return;
    }
    this.submitting.set(true);
    this.serverError.set(null);
    const { email, password } = this.form.getRawValue();
    this.auth.login({ email: email.trim(), password }).subscribe({
      next: () => void this.router.navigateByUrl(safeReturnUrl(this.returnUrl())),
      error: (error: unknown) => {
        this.submitting.set(false);
        this.serverError.set(errorMessage(error));
      },
    });
  }
}
