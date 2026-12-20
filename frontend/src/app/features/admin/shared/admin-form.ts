import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormGroup, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

import { isApiError } from '../../../core/http/api-error';

/** Classes of the text inputs, selects and textareas of the admin forms (same look as the rest of the site). */
export const FIELD_CLASS =
  'mt-1.5 min-h-11 w-full rounded-control border border-sand-300 bg-sand-50 px-4 text-base text-ink focus:border-terracotta-600 aria-[invalid=true]:border-terracotta-700 placeholder:text-ink-muted';

/** Classes of the compact filter controls above the admin tables. */
export const FILTER_CLASS =
  'mt-1 min-h-11 w-full rounded-control border border-sand-300 bg-white px-3 text-sm text-ink focus:border-terracotta-600';

/** Same rule as the backend (`ValidationPatterns.HTTP_URL`): a web URL only, without spaces. */
export const HTTP_URL = /^https?:\/\/\S+$/i;

/** `HH:mm` or `HH:mm:ss`. */
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

/** Optional http(s) URL of at most 500 characters. */
export const urlValidators = [Validators.pattern(HTTP_URL), Validators.maxLength(500)];

/** Backend `@Digits(integer = 8, fraction = 2)` on amounts. */
export function amount(control: AbstractControl): ValidationErrors | null {
  const value = control.value as number | null;
  if (value === null || value === undefined || (value as unknown) === '') {
    return null;
  }
  const [integer, fraction = ''] = Math.abs(value).toString().split('.');
  return integer.length > 8 || fraction.length > 2 ? { digits: true } : null;
}

/** Whole numbers only (counts, minutes, stars, positions). */
export function integer(control: AbstractControl): ValidationErrors | null {
  const value = control.value as number | null;
  return value === null || value === undefined || Number.isInteger(value) ? null : { integer: true };
}

/** Rejects a value made of spaces only (backend `@NotBlank`). */
export function notBlank(control: AbstractControl): ValidationErrors | null {
  const value = control.value as unknown;
  return typeof value === 'string' && value.length > 0 && value.trim() === '' ? { required: true } : null;
}

/** Required text: present and not blank. */
export const requiredText: ValidatorFn[] = [Validators.required, notBlank];

/** Optional `HH:mm` time. */
export function time(control: AbstractControl): ValidationErrors | null {
  const value = control.value as string | null;
  return !value || TIME.test(value) ? null : { time: true };
}

/**
 * French message of the first error of a control, once it has been touched (or after a submit).
 * `server` errors (backend `fieldErrors`) come first.
 */
export function fieldError(control: AbstractControl | null, label: string): string | null {
  if (!control || !control.invalid || !(control.touched || control.dirty)) {
    return null;
  }
  const errors = control.errors ?? {};
  if (errors['server']) return errors['server'] as string;
  if (errors['required']) return `${label} est obligatoire.`;
  if (errors['maxlength']) return `Au plus ${(errors['maxlength'] as { requiredLength: number }).requiredLength} caractères.`;
  if (errors['min']) return `La valeur minimale est ${(errors['min'] as { min: number }).min}.`;
  if (errors['max']) return `La valeur maximale est ${(errors['max'] as { max: number }).max}.`;
  if (errors['integer']) return 'Indiquez un nombre entier.';
  if (errors['digits']) return 'Au plus 8 chiffres avant la virgule et 2 après.';
  if (errors['pattern']) return 'Indiquez une adresse web commençant par http:// ou https://.';
  if (errors['time']) return 'Indiquez une heure au format HH:mm.';
  return 'Valeur invalide.';
}

/**
 * Puts the backend validation messages (`fieldErrors`, 400) on the matching controls; `openingHours[0].opensAt`
 * targets `openingHours.0.opensAt`. Returns the messages that match no control (to show above the form), or
 * null when the error has no `fieldErrors` at all.
 */
export function applyFieldErrors(form: FormGroup, error: unknown): string[] | null {
  if (!(error instanceof HttpErrorResponse) || !isApiError(error.error) || !error.error.fieldErrors) {
    return null;
  }
  const unmatched: string[] = [];
  for (const [field, message] of Object.entries(error.error.fieldErrors)) {
    const control = form.get(field.replace(/\[(\d+)\]/g, '.$1'));
    if (control && control.enabled) {
      control.setErrors({ server: message });
      control.markAsTouched();
    } else {
      unmatched.push(message);
    }
  }
  return unmatched;
}

/** Moves the focus to the first invalid field of a form. */
export function focusFirstInvalid(root: HTMLElement): void {
  root.querySelector<HTMLElement>('[aria-invalid="true"], input.ng-invalid, select.ng-invalid, textarea.ng-invalid')?.focus();
}

/** Trimmed text, null when empty. */
export function textOrNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/** A number input value: null when empty or not a number. */
export function numberOrNull(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/** `HH:mm` from an input or API time (`HH:mm:ss`), null when empty. */
export function timeOrNull(value: string | null | undefined): string | null {
  return value ? value.slice(0, 5) : null;
}

/** Positive integer id from a route param, null otherwise. */
export function parseId(raw: string | null | undefined): number | null {
  return raw && /^[1-9]\d{0,17}$/.test(raw) ? Number(raw) : null;
}

/** 0-based page index from a 1-based `?page=` param. */
export function pageIndex(raw: string | null | undefined): number {
  return raw && /^[1-9]\d{0,5}$/.test(raw) ? Number(raw) - 1 : 0;
}
