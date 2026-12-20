import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { Destination } from '../../../core/api/destination';
import { Itinerary, ItineraryRequest } from '../../../core/api/itinerary';
import { errorMessage } from '../../../core/http/api-error';
import { applyServerErrors, controlError, focusFirstInvalid } from '../../auth/ui/form-errors';
import { moroccoToday } from '../../catalog/shared/catalog-format';
import { DestinationService } from '../../destinations/data-access/destination.service';
import { ItineraryService } from '../../itineraries/data-access/itinerary.service';
import { parseId } from '../../itineraries/itinerary-format';
import {
  Preference,
  PREFERENCE_LABELS,
  PROFILE_LABELS,
  PROFILE_TRAVELLERS,
  TravellerProfile,
  tripFields,
  TripMeta,
  tripOf,
} from '../planner-meta';
import { addDays, tripDates } from '../planner-model';

const MAX_DAYS = 30;

type DestinationOptions = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; list: Destination[] };

function travellersRequired(group: AbstractControl): ValidationErrors | null {
  const profile = group.get('profile')?.value as TravellerProfile;
  const travellers = group.get('travellers')?.value as number | null;
  if (PROFILE_TRAVELLERS[profile] !== null) return null;
  return travellers && travellers >= 2 && travellers <= 20 ? null : { travellers: true };
}

/**
 * `/planner/new` and `/planner/:id/edit`: the trip of the travel planner. Saved as an itinerary
 * (`POST`/`PUT /api/itineraries`): title, dates from the start date and the duration, and the planner data
 * (profile, travellers, budget, main destination, preferences) in the typed fields added by migration V11.
 */
@Component({
  selector: 'mt-planner-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './planner-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class PlannerForm {
  readonly id = input<string>();

  private readonly itineraries = inject(ItineraryService);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly editing = computed(() => this.id() !== undefined);
  protected readonly tripId = computed(() => (this.editing() ? parseId(this.id()) : null));
  protected readonly loadState = signal<'ready' | 'loading' | 'not-found' | 'error'>('ready');
  protected readonly loadError = signal('');

  protected readonly profiles = Object.entries(PROFILE_LABELS) as [TravellerProfile, string][];
  protected readonly preferenceOptions = Object.entries(PREFERENCE_LABELS) as [Preference, string][];
  protected readonly maxDays = MAX_DAYS;
  protected readonly today = moroccoToday();

  /** Destinations for the select (largest page of the API, sorted by name). */
  protected readonly destinations = toSignal<DestinationOptions, DestinationOptions>(
    inject(DestinationService)
      .search({}, { page: 0, size: 100, sort: 'name,asc' })
      .pipe(
        map((page): DestinationOptions => ({ status: 'ready', list: page.content })),
        catchError((error: unknown) => of<DestinationOptions>({ status: 'error', message: errorMessage(error) })),
      ),
    { initialValue: { status: 'loading' } },
  );

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      title: ['', [Validators.required, Validators.maxLength(150)]],
      profile: ['COUPLE' as TravellerProfile, [Validators.required]],
      travellers: [null as number | null],
      budget: [null as number | null, [Validators.min(0), Validators.max(10_000_000)]],
      destinationId: [null as number | null, [Validators.required]],
      startDate: ['', [Validators.required]],
      days: [3 as number | null, [Validators.required, Validators.min(1), Validators.max(MAX_DAYS)]],
      preferences: [[] as Preference[]],
      description: ['', [Validators.maxLength(2000)]],
    },
    { validators: travellersRequired },
  );
  protected readonly profile = toSignal(this.form.controls.profile.valueChanges, { initialValue: this.form.controls.profile.value });
  protected readonly needsCount = computed(() => PROFILE_TRAVELLERS[this.profile()] === null);
  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly error = controlError;

  constructor() {
    effect(() => {
      if (this.editing()) this.load();
    });
  }

  protected togglePreference(value: Preference): void {
    const current = this.form.controls.preferences.value;
    this.form.controls.preferences.setValue(current.includes(value) ? current.filter((p) => p !== value) : [...current, value]);
    this.form.markAsDirty();
  }

  protected load(): void {
    const id = this.tripId();
    if (id === null) {
      this.loadState.set('not-found');
      return;
    }
    this.loadState.set('loading');
    this.itineraries.get(id).subscribe({
      next: (itinerary) => this.fill(itinerary),
      error: (error: unknown) => {
        this.loadError.set(errorMessage(error));
        this.loadState.set(error instanceof HttpErrorResponse && (error.status === 404 || error.status === 403) ? 'not-found' : 'error');
      },
    });
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => focusFirstInvalid(this.host.nativeElement));
      return;
    }
    const v = this.form.getRawValue();
    const meta: TripMeta = {
      profile: v.profile,
      travellers: PROFILE_TRAVELLERS[v.profile] ?? v.travellers ?? 2,
      budget: v.budget === null ? null : Math.round(v.budget * 100) / 100,
      destinationId: v.destinationId,
      preferences: v.preferences,
    };
    const request: ItineraryRequest = {
      title: v.title.trim(),
      description: v.description.trim() || null,
      startDate: v.startDate,
      endDate: addDays(v.startDate, (v.days ?? 1) - 1),
      ...tripFields(meta),
    };
    const id = this.tripId();
    this.submitting.set(true);
    this.serverError.set(null);
    (id === null ? this.itineraries.create(request) : this.itineraries.update(id, request)).subscribe({
      next: (saved) => void this.router.navigate(['/planner', saved.id]),
      error: (error: unknown) => {
        this.submitting.set(false);
        if (!applyServerErrors(this.form, error)) this.serverError.set(errorMessage(error));
      },
    });
  }

  /** Default title from the chosen destination, while the user has not typed one. */
  protected suggestTitle(destinationName: string): void {
    const title = this.form.controls.title;
    if (!title.dirty || !title.value) {
      title.setValue(`Séjour à ${destinationName}`);
    }
  }

  protected onDestinationChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const name = select.selectedOptions[0]?.dataset['name'];
    if (name) this.suggestTitle(name);
  }

  private fill(itinerary: Itinerary): void {
    const { text, meta } = tripOf(itinerary);
    const days = tripDates(itinerary.startDate, itinerary.endDate).length || null;
    this.form.reset({
      title: itinerary.title,
      profile: meta?.profile ?? 'COUPLE',
      travellers: meta && PROFILE_TRAVELLERS[meta.profile] === null ? meta.travellers : null,
      budget: meta?.budget ?? null,
      destinationId: meta?.destinationId ?? null,
      startDate: itinerary.startDate ?? '',
      days,
      preferences: meta?.preferences ?? [],
      description: text,
    });
    this.title.setTitle(`Modifier « ${itinerary.title} » · MoroccoTravelAI`);
    this.loadState.set('ready');
  }
}
