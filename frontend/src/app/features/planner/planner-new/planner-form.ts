import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';

import { Destination } from '../../../core/api/destination';
import { CurrencyCode, Itinerary, ItineraryRequest, MAX_TRIP_DAYS, MAX_TRIP_STOPS, Standing, TravelTheme as ApiTravelTheme } from '../../../core/api/itinerary';
import { errorMessage } from '../../../core/http/api-error';
import { applyServerErrors, controlError, focusFirstInvalid } from '../../auth/ui/form-errors';
import { moroccoToday } from '../../catalog/shared/catalog-format';
import { DestinationService } from '../../destinations/data-access/destination.service';
import { ItineraryService } from '../../itineraries/data-access/itinerary.service';
import { parseId } from '../../itineraries/itinerary-format';
import {
  BUDGET_INPUT_MAX,
  Preference,
  PREFERENCE_LABELS,
  PROFILE_LABELS,
  CURRENCY_LABELS,
  PROFILE_TRAVELLERS,
  STANDING_LABELS,
  THEME_LABELS,
  TravellerProfile,
  tripFields,
  TripMeta,
  tripOf,
} from '../planner-meta';
import { addDays, tripDates } from '../planner-model';

type DestinationOptions =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; list: Destination[]; truncated: boolean };

/** A secondary destination of the trip (stop), in visiting order. */
interface StopChoice {
  id: number;
  name: string;
  region: string;
}

/** Largest page of the API (`size` 100 at most). */
const DESTINATION_PAGE_SIZE = 100;
/** Pages read at most for the selects: 1 000 destinations, sorted by name. */
const DESTINATION_PAGES = 10;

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
  protected readonly maxDays = MAX_TRIP_DAYS;
  /**
   * Trip loaded for editing when it is longer than the limit (saved before it): the server keeps it as long as its
   * dates do not change, so the same start date and duration stay valid here; any other duration is limited.
   */
  private longTrip: { startDate: string; days: number } | null = null;

  /** 1 to {@link MAX_TRIP_DAYS} days, or the unchanged duration of a longer trip being edited (server rule). */
  private readonly duration = (control: AbstractControl): ValidationErrors | null => {
    const days = control.value as number | null;
    if (days === null || days <= MAX_TRIP_DAYS) return null;
    const kept = this.longTrip;
    const startDate = control.parent?.get('startDate')?.value as string | undefined;
    return kept && days === kept.days && startDate === kept.startDate ? null : { max: { max: MAX_TRIP_DAYS, actual: days } };
  };
  protected readonly today = moroccoToday();

  private readonly destinationService = inject(DestinationService);
  /**
   * Destinations of the catalog for the selects (main destination and stops), sorted by name: every page of the API
   * (100 per page), {@link DESTINATION_PAGES} pages at most; `truncated` when the catalog has more.
   */
  protected readonly destinations = toSignal<DestinationOptions, DestinationOptions>(
    this.allDestinations().pipe(catchError((error: unknown) => of<DestinationOptions>({ status: 'error', message: errorMessage(error) }))),
    { initialValue: { status: 'loading' } },
  );

  /** Secondary destinations (stops), in the order chosen by the user; position 0 first. Always sent. */
  protected readonly stops = signal<StopChoice[]>([]);
  protected readonly maxStops = MAX_TRIP_STOPS;
  /** Destination chosen to be added to the stops. */
  protected readonly stopChoice = new FormControl<number | null>(null);
  /** Information on the stops (limit, refused or removed destination), announced politely. */
  protected readonly stopNotice = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      title: ['', [Validators.required, Validators.maxLength(150)]],
      profile: ['COUPLE' as TravellerProfile, [Validators.required]],
      travellers: [null as number | null],
      budget: [null as number | null, [Validators.min(0), Validators.max(BUDGET_INPUT_MAX)]],
      currency: ['MAD' as CurrencyCode],
      destinationId: [null as number | null, [Validators.required]],
      startDate: ['', [Validators.required]],
      days: [3 as number | null, [Validators.required, Validators.min(1), this.duration]],
      preferences: [[] as Preference[]],
      // V12 criteria: null = not chosen. Always sent: null clears the saved value, so the edit form is pre-filled.
      theme: [null as ApiTravelTheme | null],
      standing: [null as Standing | null],
      description: ['', [Validators.maxLength(2000)]],
    },
    { validators: travellersRequired },
  );
  protected readonly profile = toSignal(this.form.controls.profile.valueChanges, { initialValue: this.form.controls.profile.value });
  protected readonly needsCount = computed(() => PROFILE_TRAVELLERS[this.profile()] === null);
  protected readonly currencyOptions = Object.entries(CURRENCY_LABELS) as [CurrencyCode, string][];
  protected readonly currency = toSignal(this.form.controls.currency.valueChanges, { initialValue: this.form.controls.currency.value });
  protected readonly themeOptions = Object.entries(THEME_LABELS) as [ApiTravelTheme, string][];
  protected readonly standingOptions = Object.entries(STANDING_LABELS) as [Standing, string][];
  protected readonly standing = toSignal(this.form.controls.standing.valueChanges, { initialValue: this.form.controls.standing.value });
  private readonly mainDestinationId = toSignal(this.form.controls.destinationId.valueChanges, {
    initialValue: this.form.controls.destinationId.value,
  });
  /** Destinations that can be added: neither the main destination nor a stop already chosen. */
  protected readonly stopOptions = computed(() => {
    const ds = this.destinations();
    if (ds.status !== 'ready') return [];
    const main = this.mainDestinationId();
    const chosen = new Set(this.stops().map((s) => s.id));
    return ds.list.filter((d) => d.id !== main && !chosen.has(d.id));
  });
  protected readonly stopsFull = computed(() => this.stops().length >= MAX_TRIP_STOPS);
  protected readonly submitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly error = controlError;

  constructor() {
    effect(() => {
      if (this.editing()) this.load();
    });
    // The duration rule of a longer trip depends on the start date.
    this.form.controls.startDate.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.days.updateValueAndValidity({ emitEvent: false }));
    // A stop chosen as the main destination leaves the stops (the server refuses both at once); the others stay.
    this.form.controls.destinationId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      const stop = this.stops().find((s) => s.id === id);
      if (!stop) return;
      this.stops.update((list) => list.filter((s) => s.id !== id));
      this.stopNotice.set(`« ${stop.name} » est maintenant la destination principale : elle a été retirée des destinations secondaires.`);
    });
  }

  // ---------- Secondary destinations (stops) ----------

  /** Adds the chosen destination at the end: never the main destination, a stop twice, or more than the limit. */
  protected addStop(): void {
    const id = this.stopChoice.value;
    const ds = this.destinations();
    const destination = ds.status === 'ready' ? ds.list.find((d) => d.id === id) : undefined;
    if (id === null || !destination) return;
    if (id === this.form.controls.destinationId.value) {
      this.stopNotice.set(`« ${destination.name} » est la destination principale : elle ne peut pas être aussi une destination secondaire.`);
    } else if (this.stops().some((s) => s.id === id)) {
      this.stopNotice.set(`« ${destination.name} » figure déjà parmi les destinations secondaires.`);
    } else if (this.stopsFull()) {
      this.stopNotice.set(`Limite atteinte : ${MAX_TRIP_STOPS} destinations secondaires au plus.`);
    } else {
      this.stops.update((list) => [...list, { id: destination.id, name: destination.name, region: destination.region }]);
      this.stopNotice.set(`« ${destination.name} » ajoutée aux destinations secondaires.`);
    }
    this.stopChoice.setValue(null);
    this.form.markAsDirty();
  }

  protected removeStop(index: number): void {
    const stop = this.stops()[index];
    if (!stop) return;
    this.stops.update((list) => list.filter((_, i) => i !== index));
    this.stopNotice.set(`« ${stop.name} » retirée des destinations secondaires.`);
    this.form.markAsDirty();
  }

  /** Moves a stop one place up (-1) or down (1); only the order changes. */
  protected moveStop(index: number, offset: -1 | 1): void {
    const list = [...this.stops()];
    const target = index + offset;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    this.stops.set(list);
    this.stopNotice.set(`« ${list[target].name} » est maintenant en position ${target + 1}.`);
    this.form.markAsDirty();
  }

  /** Error shown under the duration field. */
  protected durationError(): string {
    const kept = this.longTrip;
    return kept
      ? `La durée doit être comprise entre 1 et ${MAX_TRIP_DAYS} jours (ou rester de ${kept.days} jours avec la même date d’arrivée).`
      : `La durée doit être comprise entre 1 et ${MAX_TRIP_DAYS} jours.`;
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
      // The budget is typed in this currency; the server converts it to MAD with the rate it freezes.
      currency: v.currency,
      // Three-state on the server: null clears, a value replaces (the edit form shows the saved values).
      theme: v.theme ?? null,
      standing: v.standing ?? null,
      // Always sent, in the order shown: [] removes every stop (absent would keep them on the server).
      stopDestinationIds: this.stops().map((s) => s.id),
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

  /** Every page of destinations (sorted by name), up to {@link DESTINATION_PAGES} pages. */
  private allDestinations(): Observable<DestinationOptions> {
    const read = (page: number) => this.destinationService.search({}, { page, size: DESTINATION_PAGE_SIZE, sort: 'name,asc' });
    return read(0).pipe(
      switchMap((first) => {
        const pages = Math.min(first.totalPages, DESTINATION_PAGES);
        const others = Array.from({ length: Math.max(pages - 1, 0) }, (_, i) => read(i + 1));
        return (others.length ? forkJoin(others) : of([])).pipe(
          map((rest): DestinationOptions => {
            const seen = new Set<number>();
            const list = [first, ...rest].flatMap((p) => p.content).filter((d) => !seen.has(d.id) && seen.add(d.id));
            return { status: 'ready', list, truncated: first.totalPages > DESTINATION_PAGES };
          }),
        );
      }),
    );
  }

  private fill(itinerary: Itinerary): void {
    const { text, meta } = tripOf(itinerary);
    const days = tripDates(itinerary.startDate, itinerary.endDate).length || null;
    this.longTrip = days !== null && days > MAX_TRIP_DAYS && itinerary.startDate ? { startDate: itinerary.startDate, days } : null;
    this.form.reset({
      title: itinerary.title,
      profile: meta?.profile ?? 'COUPLE',
      travellers: meta && PROFILE_TRAVELLERS[meta.profile] === null ? meta.travellers : null,
      // Budget shown in the currency of the server amounts (MAD while no rate is frozen), never converted here.
      budget: itinerary.budgetAmount ?? meta?.budget ?? null,
      currency: itinerary.budgetCurrency ?? 'MAD',
      destinationId: meta?.destinationId ?? null,
      startDate: itinerary.startDate ?? '',
      days,
      preferences: meta?.preferences ?? [],
      // Saved criteria shown as they are: saving without touching them sends them back unchanged.
      theme: itinerary.theme ?? null,
      standing: itinerary.standing ?? null,
      description: text,
    });
    // Stops in the order of the API (positions 0..n-1), sent back unchanged unless the user changes them.
    this.stops.set(
      [...(itinerary.stops ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((s) => ({ id: s.destination.id, name: s.destination.name, region: s.destination.region })),
    );
    this.stopNotice.set(null);
    this.title.setTitle(`Modifier « ${itinerary.title} » · MoroccoTravelAI`);
    this.loadState.set('ready');
  }
}
