import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { Reservation, RESERVATION_LIMITS, ReservableType } from '../../../core/api/reservation';
import { AuthService } from '../../../core/auth/auth.service';
import { LoginReason } from '../../../core/auth/return-url';
import { errorMessage } from '../../../core/http/api-error';
import { applyServerErrors, focusFirstInvalid } from '../../auth/ui/form-errors';
import { moroccoToday } from '../../catalog/shared/catalog-format';
import { ReservationService } from '../data-access/reservation.service';
import { addDays, guestsLabel, nightsBetween, reservationDateError, reservationDates, reservationPeriod } from '../reservation-rules';

/**
 * Reservation request form of an accommodation (arrival and departure) or an activity (a single date), shown on
 * their detail pages. A visitor gets a link to sign in and come back. No payment: the request is PENDING until
 * an administrator confirms or rejects it.
 */
@Component({
  selector: 'mt-reservation-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './reservation-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
})
export class ReservationForm {
  readonly listingId = input.required<number>();
  readonly listingType = input.required<ReservableType>();
  readonly listingName = input.required<string>();
  /** Page to come back to after signing in; this page by default (e.g. the listing's detail page from a panel). */
  readonly returnUrl = input<string | null>(null);

  protected readonly auth = inject(AuthService);
  private readonly reservations = inject(ReservationService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly limits = RESERVATION_LIMITS;
  protected readonly isStay = computed(() => this.listingType() === 'ACCOMMODATION');
  protected readonly today = signal(moroccoToday());
  protected readonly lastDay = computed(() => addDays(this.today(), RESERVATION_LIMITS.maxDaysAhead));

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      startDate: ['', [Validators.required]],
      endDate: [''],
      guests: [2 as number | null, [Validators.required, Validators.min(RESERVATION_LIMITS.minGuests), Validators.max(RESERVATION_LIMITS.maxGuests), Validators.pattern(/^\d+$/)]],
      message: ['', [Validators.maxLength(RESERVATION_LIMITS.maxMessageLength)]],
    },
    { validators: reservationDates(() => this.listingType(), () => this.today()) },
  );

  protected readonly submitted = signal(false);
  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly created = signal<Reservation | null>(null);

  protected readonly period = reservationPeriod;
  protected readonly guestsLabel = guestsLabel;

  constructor() {
    // Another listing in the same page component: start again.
    effect(() => {
      this.listingId();
      untracked(() => this.restart());
    });
  }

  /** Return URL of the sign-in link: the given page, or this page. */
  protected loginParams(): { returnUrl: string; reason: LoginReason } {
    return { returnUrl: this.returnUrl() ?? this.router.url, reason: 'required' };
  }

  protected startError(): string | null {
    const control = this.form.controls.startDate;
    if (!this.shown(control)) return null;
    if (control.errors?.['server']) return control.errors['server'] as string;
    if (control.hasError('required')) return this.isStay() ? 'La date d’arrivée est obligatoire.' : 'La date est obligatoire.';
    return null;
  }

  protected endError(): string | null {
    const control = this.form.controls.endDate;
    return this.shown(control) && control.errors?.['server'] ? (control.errors['server'] as string) : null;
  }

  /** Date rule broken by the pair of dates (past, too far, order, length of stay). */
  protected datesError(): string | null {
    const { startDate, endDate } = this.form.controls;
    const touched = this.submitted() || startDate.touched || (this.isStay() && endDate.touched);
    return touched ? reservationDateError(this.form.errors) : null;
  }

  protected guestsError(): string | null {
    const control = this.form.controls.guests;
    if (!this.shown(control)) return null;
    if (control.errors?.['server']) return control.errors['server'] as string;
    if (control.hasError('required')) return 'Le nombre de personnes est obligatoire.';
    return `Le nombre de personnes doit être un entier compris entre ${RESERVATION_LIMITS.minGuests} et ${RESERVATION_LIMITS.maxGuests}.`;
  }

  protected messageError(): string | null {
    const control = this.form.controls.message;
    if (!this.shown(control)) return null;
    if (control.errors?.['server']) return control.errors['server'] as string;
    return `Le message ne doit pas dépasser ${RESERVATION_LIMITS.maxMessageLength} caractères.`;
  }

  /** "3 nuits" under the dates of a valid stay. */
  protected nights(): number | null {
    const { startDate, endDate } = this.form.getRawValue();
    if (!this.isStay() || !startDate || !endDate || this.form.errors) return null;
    const nights = nightsBetween(startDate, endDate);
    return nights && nights > 0 ? nights : null;
  }

  protected submit(): void {
    this.submitted.set(true);
    this.today.set(moroccoToday());
    this.form.updateValueAndValidity();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => focusFirstInvalid(this.host.nativeElement));
      return;
    }
    const { startDate, endDate, guests, message } = this.form.getRawValue();
    this.submitting.set(true);
    this.serverError.set(null);
    this.reservations
      .create({
        listingId: this.listingId(),
        startDate,
        endDate: this.isStay() ? endDate : null,
        guests: Number(guests),
        message: message.trim() || null,
      })
      .subscribe({
        next: (reservation) => {
          this.submitting.set(false);
          this.created.set(reservation);
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          if (!applyServerErrors(this.form, error)) {
            // Business rule (400), same listing and date (409), too many pending requests (422)…
            this.serverError.set(errorMessage(error));
          }
        },
      });
  }

  /** Back to an empty form (after a sent request, or for another listing). */
  protected restart(): void {
    this.form.reset({ startDate: '', endDate: '', guests: 2, message: '' });
    this.submitted.set(false);
    this.serverError.set(null);
    this.created.set(null);
  }

  private shown(control: { invalid: boolean; touched: boolean; dirty: boolean }): boolean {
    return control.invalid && (control.touched || control.dirty || this.submitted());
  }
}
