import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../../core/auth/auth.service';
import { LoginReason } from '../../../core/auth/return-url';
import { errorMessage } from '../../../core/http/api-error';
import {
  applyServerErrors,
  controlError,
  focusFirstInvalid,
  matchingPasswords,
  PASSWORD_HINT,
  PASSWORD_PATTERN,
} from '../../auth/ui/form-errors';
import { AccountService } from '../data-access/account.service';

const SINCE = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });

/**
 * Account page `/account`: identity, name change (`PUT /api/users/me`), password change (`PUT /api/users/me/password`,
 * which closes every session: the user signs in again) and sign-out.
 */
@Component({
  selector: 'mt-profile',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './profile.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Profile {
  private readonly auth = inject(AuthService);
  private readonly account = inject(AccountService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly user = this.auth.user;
  protected readonly since = computed(() => {
    const created = this.user()?.createdAt;
    return created ? SINCE.format(new Date(created)) : null;
  });

  protected readonly profileForm = this.fb.group({
    firstName: [this.user()?.firstName ?? '', [Validators.required, Validators.maxLength(100)]],
    lastName: [this.user()?.lastName ?? '', [Validators.required, Validators.maxLength(100)]],
  });
  protected readonly savingProfile = signal(false);
  protected readonly profileMessage = signal<{ tone: 'success' | 'error'; text: string } | null>(null);

  protected readonly passwordForm = this.fb.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72), Validators.pattern(PASSWORD_PATTERN)]],
      confirm: ['', [Validators.required]],
    },
    { validators: matchingPasswords('newPassword', 'confirm') },
  );
  protected readonly savingPassword = signal(false);
  protected readonly passwordError = signal<string | null>(null);

  protected readonly passwordHint = PASSWORD_HINT;
  protected readonly error = controlError;

  constructor() {
    // The session holds the user of the last sign-in or refresh: reload it to show up-to-date data.
    this.account.me().subscribe({
      next: (fresh) => {
        this.auth.updateUser(fresh);
        if (this.profileForm.pristine) {
          this.profileForm.reset({ firstName: fresh.firstName, lastName: fresh.lastName });
        }
      },
      error: () => undefined, // The data of the session stays displayed.
    });
  }

  protected saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      setTimeout(() => focusFirstInvalid(this.host.nativeElement));
      return;
    }
    this.savingProfile.set(true);
    this.profileMessage.set(null);
    const { firstName, lastName } = this.profileForm.getRawValue();
    this.account.updateProfile({ firstName: firstName.trim(), lastName: lastName.trim() }).subscribe({
      next: (updated) => {
        this.auth.updateUser(updated);
        this.profileForm.reset({ firstName: updated.firstName, lastName: updated.lastName });
        this.savingProfile.set(false);
        this.profileMessage.set({ tone: 'success', text: 'Vos informations ont été enregistrées.' });
      },
      error: (error: unknown) => {
        this.savingProfile.set(false);
        if (!applyServerErrors(this.profileForm, error)) {
          this.profileMessage.set({ tone: 'error', text: errorMessage(error) });
        }
      },
    });
  }

  protected changePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      setTimeout(() => focusFirstInvalid(this.host.nativeElement));
      return;
    }
    this.savingPassword.set(true);
    this.passwordError.set(null);
    const { currentPassword, newPassword } = this.passwordForm.getRawValue();
    this.account.changePassword({ currentPassword, newPassword }).subscribe({
      next: () => {
        // Every session is closed by the server: sign in again with the new password.
        this.auth.clear();
        const reason: LoginReason = 'password-changed';
        void this.router.navigate(['/auth/login'], { queryParams: { reason, returnUrl: '/account' } });
      },
      error: (error: unknown) => {
        this.savingPassword.set(false);
        if (error instanceof HttpErrorResponse && error.status === 400 && !error.error?.fieldErrors) {
          // Wrong current password.
          this.passwordForm.controls.currentPassword.setErrors({ server: errorMessage(error) });
          this.passwordForm.controls.currentPassword.markAsTouched();
        } else if (!applyServerErrors(this.passwordForm, error)) {
          this.passwordError.set(errorMessage(error));
        }
      },
    });
  }

  protected logout(): void {
    this.auth.logout().subscribe(() => void this.router.navigateByUrl('/'));
  }
}
