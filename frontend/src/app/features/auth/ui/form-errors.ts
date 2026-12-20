import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormGroup, ValidationErrors, ValidatorFn } from '@angular/forms';

import { isApiError } from '../../../core/http/api-error';

/** Same rule as the backend (`PasswordRules`): at least one letter and one digit. */
export const PASSWORD_PATTERN = /^(?=.*\p{L})(?=.*\d).+$/u;
export const PASSWORD_HINT = '8 à 72 caractères, avec au moins une lettre et un chiffre.';

/** French message of the first validation error of a control, once the user has interacted with it. */
export function controlError(control: AbstractControl | null, label: string): string | null {
  if (!control || !control.invalid || !(control.touched || control.dirty)) {
    return null;
  }
  const errors = control.errors ?? {};
  if (errors['server']) return errors['server'] as string;
  if (errors['required']) return `${label} est obligatoire.`;
  if (errors['email']) return 'Indiquez une adresse e-mail valide, par exemple nom@exemple.ma.';
  if (errors['minlength']) return `Au moins ${(errors['minlength'] as { requiredLength: number }).requiredLength} caractères.`;
  if (errors['maxlength']) return `Au plus ${(errors['maxlength'] as { requiredLength: number }).requiredLength} caractères.`;
  if (errors['pattern']) return 'Le mot de passe doit contenir au moins une lettre et un chiffre.';
  if (errors['mismatch']) return 'Les deux mots de passe ne correspondent pas.';
  return 'Valeur invalide.';
}

/** Group validator: `confirm` must equal `password` (error set on `confirm`). */
export function matchingPasswords(password: string, confirm: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const target = group.get(confirm);
    const mismatch = !!target?.value && target.value !== group.get(password)?.value;
    if (mismatch) {
      target?.setErrors({ ...(target.errors ?? {}), mismatch: true });
    } else if (target?.hasError('mismatch')) {
      const { mismatch: _removed, ...rest } = target.errors ?? {};
      target.setErrors(Object.keys(rest).length ? rest : null);
    }
    return null;
  };
}

/**
 * Puts the backend's validation messages (`fieldErrors`, 400) on the matching controls.
 * Returns true when at least one field received a message.
 */
export function applyServerErrors(form: FormGroup, error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || !isApiError(error.error) || !error.error.fieldErrors) {
    return false;
  }
  let applied = false;
  for (const [field, message] of Object.entries(error.error.fieldErrors)) {
    const control = form.get(field);
    if (control) {
      control.setErrors({ server: message });
      control.markAsTouched();
      applied = true;
    }
  }
  return applied;
}

/** Moves the focus to the first invalid field of a form element. */
export function focusFirstInvalid(root: HTMLElement): void {
  root.querySelector<HTMLElement>('[aria-invalid="true"], .ng-invalid:not(form)')?.focus();
}
