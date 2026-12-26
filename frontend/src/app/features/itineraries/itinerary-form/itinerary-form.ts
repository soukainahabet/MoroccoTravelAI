import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import { Itinerary, ItineraryRequest } from '../../../core/api/itinerary';
import { errorMessage } from '../../../core/http/api-error';
import { applyServerErrors, controlError, focusFirstInvalid } from '../../auth/ui/form-errors';
import { tripFields, TripMeta, tripOf } from '../../planner/planner-meta';
import { ItineraryService } from '../data-access/itinerary.service';
import { parseId } from '../itinerary-format';

/** End date not before start date (same rule as the backend). */
function datesInOrder(group: AbstractControl): ValidationErrors | null {
  const start = group.get('startDate')?.value as string;
  const end = group.get('endDate')?.value as string;
  return start && end && end < start ? { dateOrder: true } : null;
}

/** `/itineraries/new` and `/itineraries/:id/edit`: title, description and dates of an itinerary. */
@Component({
  selector: 'mt-itinerary-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './itinerary-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ItineraryForm {
  /** Route param of the edit page; absent on the creation page. */
  readonly id = input<string>();

  private readonly itineraries = inject(ItineraryService);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly itineraryId = computed(() => (this.id() === undefined ? null : parseId(this.id())));
  protected readonly editing = computed(() => this.id() !== undefined);
  /** Edit page only: loading of the itinerary to edit. */
  protected readonly loadState = signal<'loading' | 'ready' | 'not-found' | 'error'>('ready');
  protected readonly loadError = signal('');

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      title: ['', [Validators.required, Validators.maxLength(150)]],
      description: ['', [Validators.maxLength(2000)]],
      startDate: [''],
      endDate: [''],
    },
    { validators: datesInOrder },
  );
  /**
   * Planner data of a travel planner trip, sent back as is when its title, text or dates are edited here
   * (a PUT clears the absent fields). Data still in the legacy text block is saved in the typed fields.
   */
  private plannerMeta: TripMeta | null = null;
  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly error = controlError;

  constructor() {
    effect(() => {
      if (this.editing()) {
        this.load();
      }
    });
  }

  protected load(): void {
    const id = this.itineraryId();
    if (id === null) {
      this.loadState.set('not-found');
      return;
    }
    this.loadState.set('loading');
    this.itineraries.get(id).subscribe({
      next: (itinerary) => {
        const trip = tripOf(itinerary);
        this.plannerMeta = trip.meta;
        this.form.reset({
          title: itinerary.title,
          description: trip.text,
          startDate: itinerary.startDate ?? '',
          endDate: itinerary.endDate ?? '',
        });
        this.title.setTitle(`Modifier « ${itinerary.title} » · MoroccoTravelAI`);
        this.loadState.set('ready');
      },
      error: (error: unknown) => {
        const notFound = error instanceof HttpErrorResponse && (error.status === 404 || error.status === 403);
        this.loadError.set(errorMessage(error));
        this.loadState.set(notFound ? 'not-found' : 'error');
      },
    });
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => focusFirstInvalid(this.host.nativeElement));
      return;
    }
    const { title, description, startDate, endDate } = this.form.getRawValue();
    const request: ItineraryRequest = {
      title: title.trim(),
      description: description.trim() || null,
      startDate: startDate || null,
      endDate: endDate || null,
      ...tripFields(this.plannerMeta),
    };
    const id = this.itineraryId();
    const call: Observable<Itinerary> = id === null ? this.itineraries.create(request) : this.itineraries.update(id, request);
    this.submitting.set(true);
    this.serverError.set(null);
    call.subscribe({
      next: (saved) => void this.router.navigate(['/itineraries', saved.id]),
      error: (error: unknown) => {
        this.submitting.set(false);
        if (!applyServerErrors(this.form, error)) {
          // Dates refused because of existing steps, maximum reached (422)…
          this.serverError.set(errorMessage(error));
        }
      },
    });
  }
}
