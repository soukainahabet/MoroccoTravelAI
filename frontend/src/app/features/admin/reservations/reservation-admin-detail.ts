import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AdminReservation, RESERVATION_STATUS_LABELS } from '../../../core/api/admin';
import { errorMessage } from '../../../core/http/api-error';
import { formatPeriod } from '../../catalog/shared/catalog-format';
import { AdminReservationService } from '../data-access/admin-reservation.service';
import { AdminAlert, Notice } from '../shared/admin-alert';
import { FIELD_CLASS, fieldError, parseId, textOrNull } from '../shared/admin-form';
import { formatInstant, RESERVATION_STATUS_CLASSES, TARGET_TYPE_LABELS } from '../shared/admin-format';
import { ConfirmDialog } from '../shared/confirm-dialog';

/** `/admin/reservations/:id`: a request in detail; a pending one can be confirmed or rejected, with a note. */
@Component({
  selector: 'mt-reservation-admin-detail',
  imports: [RouterLink, ReactiveFormsModule, ConfirmDialog, AdminAlert],
  templateUrl: './reservation-admin-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ReservationAdminDetail {
  readonly id = input<string>();

  private readonly reservations = inject(AdminReservationService);

  protected readonly reservationId = computed(() => parseId(this.id()));
  protected readonly loadState = signal<'loading' | 'ready' | 'not-found' | 'error'>('loading');
  protected readonly loadError = signal('');
  protected readonly reservation = signal<AdminReservation | null>(null);

  protected readonly note = new FormControl('', { nonNullable: true, validators: Validators.maxLength(1000) });
  protected readonly deciding = signal<'confirm' | 'reject' | null>(null);
  protected readonly confirmingReject = signal(false);
  protected readonly rejectError = signal<string | null>(null);
  protected readonly notice = signal<Notice | null>(null);

  protected readonly fieldClass = FIELD_CLASS;
  protected readonly statusLabels = RESERVATION_STATUS_LABELS;
  protected readonly statusClasses = RESERVATION_STATUS_CLASSES;
  protected readonly targetLabels = TARGET_TYPE_LABELS;
  protected readonly date = formatInstant;
  protected readonly error = fieldError;
  protected readonly period = (start: string, end: string | null) => formatPeriod(start, end ?? start);

  constructor() {
    effect(() => {
      this.reservationId();
      this.load();
    });
  }

  protected load(): void {
    const id = this.reservationId();
    if (id === null) {
      this.loadState.set('not-found');
      return;
    }
    this.loadState.set('loading');
    this.reservations.get(id).subscribe({
      next: (r) => {
        this.reservation.set(r);
        this.loadState.set('ready');
      },
      error: (error: unknown) => {
        this.loadError.set(errorMessage(error));
        this.loadState.set(error instanceof HttpErrorResponse && error.status === 404 ? 'not-found' : 'error');
      },
    });
  }

  protected confirm(): void {
    this.decide('confirm');
  }

  protected askReject(): void {
    if (this.note.invalid) {
      this.note.markAsTouched();
      return;
    }
    this.rejectError.set(null);
    this.confirmingReject.set(true);
  }

  protected decide(decision: 'confirm' | 'reject'): void {
    const r = this.reservation();
    if (!r || this.note.invalid) {
      this.note.markAsTouched();
      return;
    }
    const note = textOrNull(this.note.value);
    const call = decision === 'confirm' ? this.reservations.confirm(r.id, note) : this.reservations.reject(r.id, note);
    this.deciding.set(decision);
    this.notice.set(null);
    call.subscribe({
      next: (updated) => {
        this.deciding.set(null);
        this.confirmingReject.set(false);
        this.reservation.set(updated);
        this.note.reset('');
        this.notice.set({
          kind: 'success',
          message: decision === 'confirm' ? 'La demande a été confirmée ; le voyageur a été notifié.' : 'La demande a été refusée ; le voyageur a été notifié.',
        });
      },
      error: (error: unknown) => {
        this.deciding.set(null);
        // 422: no longer pending (cancelled by the traveller, decided by another administrator…).
        if (this.confirmingReject()) {
          this.rejectError.set(errorMessage(error));
        } else {
          this.notice.set({ kind: 'error', message: errorMessage(error) });
        }
      },
    });
  }
}
