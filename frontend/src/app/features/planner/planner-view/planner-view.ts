import { HttpErrorResponse } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { catchError, EMPTY, filter, map, merge, Observable, of, switchMap, tap } from 'rxjs';

import { Destination } from '../../../core/api/destination';
import { BudgetCategory, Itinerary, ItineraryItem, ItineraryItemRequest, ItineraryStop } from '../../../core/api/itinerary';
import { Activity, ACTIVITY_CATEGORY_LABELS, PRICE_RANGE_LABELS, Restaurant } from '../../../core/api/listing';
import { errorMessage } from '../../../core/http/api-error';
import { formatAmount, formatDay, formatMoney, formatRate } from '../../catalog/shared/catalog-format';
import { ListingService } from '../../catalog/data-access/listing.service';
import { DestinationService } from '../../destinations/data-access/destination.service';
import { formatDuration } from '../../destinations/destination-detail/detail-format';
import { ItineraryService } from '../../itineraries/data-access/itinerary.service';
import { parseId } from '../../itineraries/itinerary-format';
import { PickedTarget, TargetPicker } from '../../itineraries/target-picker/target-picker';
import { MapPoint } from '../../map/map-data';
import { MapView } from '../../map/map-view/map-view';
import { Meal, MEAL_LABELS, MEAL_TIMES, NOTES_MAX, PREFERENCE_LABELS, PROFILE_LABELS, STANDING_LABELS, StepKind, THEME_LABELS, tripOf, TripMeta } from '../planner-meta';
import { isLocated, PlannedDay, PlannedStep, planDays, priceUnitLabel, tripDates } from '../planner-model';

type PageState = { status: 'loading' } | { status: 'not-found' } | { status: 'error'; message: string } | { status: 'ready'; itinerary: Itinerary };

/** Step being added (target chosen or not yet) or edited. */
type Editor = { mode: 'add'; target: PickedTarget | null } | { mode: 'edit'; step: PlannedStep };

type Suggestions<T> = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; list: T[] };

const KIND_LABELS: Readonly<Record<StepKind, string>> = {
  destination: 'Destination',
  accommodation: 'Hébergement',
  restaurant: 'Restaurant',
  activity: 'Activité',
  event: 'Événement',
};
const SUGGESTIONS = 6;

/** A city of the trip where suggestions and the catalog search are made: the main destination or a stop. */
export interface TripPlace {
  id: number;
  /** Name given by the API; null while the main destination of a trip saved before V11 is not loaded yet. */
  name: string | null;
  main: boolean;
}

/**
 * `/planner/:id`: day-by-day programme of a trip. Steps are real catalog elements, placed on a day with a time
 * (and a meal for restaurants); costs come from the published prices, distances from the real coordinates, and
 * the selected day is drawn on the map. Every change is saved at once through `/api/itineraries`.
 * The order of the steps is the user's only (P1.c.4.c.2): a new step goes after the others (server rule), a changed
 * step keeps its place, whatever its date or time; only the ↑/↓ buttons change the order. A failed change is
 * followed by a reload, so that the programme shown is always the one saved.
 */

@Component({
  selector: 'mt-planner-view',
  imports: [DecimalPipe, ReactiveFormsModule, RouterLink, TargetPicker, MapView],
  templateUrl: './planner-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class PlannerView {
  readonly id = input.required<string>();

  private readonly itineraries = inject(ItineraryService);
  private readonly listings = inject(ListingService);
  private readonly destinationService = inject(DestinationService);
  private readonly router = inject(Router);
  private readonly title = inject(Title);

  protected readonly tripId = computed(() => parseId(this.id()));
  protected readonly state = signal<PageState>({ status: 'loading' });
  protected readonly busy = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly editor = signal<Editor | null>(null);
  protected readonly confirmDelete = signal(false);
  /** Day shown on the map and receiving new steps; 0 = steps without date. */
  protected readonly selectedDay = signal(1);
  protected readonly mapScope = signal<'day' | 'trip'>('day');

  protected readonly itinerary = computed(() => {
    const s = this.state();
    return s.status === 'ready' ? s.itinerary : null;
  });
  protected readonly trip = computed(() => {
    const itinerary = this.itinerary();
    return itinerary ? tripOf(itinerary) : { text: '', meta: null };
  });
  /** Planner data; an itinerary created elsewhere is shown with neutral defaults (1 traveller, no budget). */
  protected readonly meta = computed<TripMeta>(
    () => this.trip().meta ?? { profile: 'SOLO', travellers: 1, budget: null, destinationId: null, preferences: [] },
  );
  protected readonly isPlannerTrip = computed(() => this.trip().meta !== null);
  protected readonly days = computed<PlannedDay[]>(() => {
    const itinerary = this.itinerary();
    return itinerary ? planDays(itinerary) : [];
  });
  protected readonly dates = computed(() => {
    const it = this.itinerary();
    return it ? tripDates(it.startDate, it.endDate) : [];
  });
  /** Trip without (complete) dates: no day tabs, every step stays « À planifier » (`visitDate: null`). */
  protected readonly undated = computed(() => this.itinerary() !== null && this.dates().length === 0);
  /**
   * Day shown: the selected one, else the first; for a trip without dates, its steps to plan (empty if none yet),
   * so that steps can be added before the dates are known.
   */
  protected readonly currentDay = computed<PlannedDay | null>(() => {
    const days = this.days();
    const found = days.find((d) => d.index === this.selectedDay()) ?? days[0];
    if (found) return found;
    if (!this.undated()) return null;
    return { index: 0, date: null, steps: [], estimated: this.budget()?.unscheduled ?? null, planned: null, over: false, unknownPrices: 0 };
  });

  /** Budget computed by the server (envelopes 40/30/30, days, warnings); null if the server does not provide it. */
  protected readonly budget = computed(() => this.itinerary()?.budgetBreakdown ?? null);
  protected readonly envelopeLabels: Readonly<Record<BudgetCategory, string>> = {
    ACCOMMODATION: 'Hébergement',
    FOOD: 'Restauration',
    TRANSPORT_AND_VISITS: 'Transport et visites',
  };

  protected readonly destination = signal<Destination | null>(null);
  /**
   * Secondary destinations in visiting order (`position`, possibly not consecutive), on a sorted copy: the array
   * received from the API is never changed. Empty for a trip without stops or saved before V12 (no `stops`).
   */
  protected readonly stops = computed<ItineraryStop[]>(() => {
    const s = this.state();
    return s.status === 'ready' ? [...(s.itinerary.stops ?? [])].sort((a, b) => a.position - b.position) : [];
  });
  /** Name of the main destination as the API gives it (or as loaded for a trip saved before V11); null if unknown. */
  protected readonly mainDestinationName = computed(() => {
    const s = this.state();
    return (s.status === 'ready' ? s.itinerary.mainDestination?.name : null) ?? this.destination()?.name ?? null;
  });
  /** Cities of the trip: the main destination first, then the stops in visiting order (each city once). */
  protected readonly tripPlaces = computed<TripPlace[]>(() => {
    const places: TripPlace[] = [];
    const mainId = this.itinerary() ? this.meta().destinationId : null;
    if (mainId !== null) places.push({ id: mainId, name: this.mainDestinationName(), main: true });
    for (const stop of this.stops()) {
      if (!places.some((p) => p.id === stop.destination.id)) places.push({ id: stop.destination.id, name: stop.destination.name, main: false });
    }
    return places;
  });
  /** City chosen in the « Ville » select, for this page only; null = the default city. */
  protected readonly selectedPlaceId = signal<number | null>(null);
  /**
   * City of the suggestions and of the catalog search of the step editor: the chosen city while it is still in the
   * trip, otherwise the main destination, otherwise the first stop; null for a trip without any destination.
   */
  protected readonly searchPlace = computed<TripPlace | null>(() => {
    const places = this.tripPlaces();
    const chosen = this.selectedPlaceId();
    return places.find((p) => p.id === chosen) ?? places[0] ?? null;
  });
  protected readonly restaurants = signal<Suggestions<Restaurant>>({ status: 'loading' });
  protected readonly activities = signal<Suggestions<Activity>>({ status: 'loading' });

  protected readonly mapPoints = computed<MapPoint[]>(() => {
    const days = this.mapScope() === 'trip' ? this.days().filter((d) => d.index > 0) : this.currentDay() ? [this.currentDay()!] : [];
    const points: MapPoint[] = [];
    let n = 0;
    for (const day of days) {
      for (const step of day.steps) {
        n++;
        const target = step.item.target;
        if (isLocated(target)) {
          points.push({
            id: step.item.id,
            name: target.name,
            latitude: target.latitude,
            longitude: target.longitude,
            category: step.meta.kind,
            badge: String(this.mapScope() === 'trip' ? day.index : n),
          });
        }
      }
    }
    return points;
  });
  protected readonly unlocatedSteps = computed(() => {
    const day = this.mapScope() === 'trip' ? null : this.currentDay();
    const steps = day ? day.steps.length : this.days().filter((d) => d.index > 0).reduce((s, d) => s + d.steps.length, 0);
    return steps - this.mapPoints().length;
  });
  protected readonly highlighted = signal<number | null>(null);
  /** Saved date of the edited step that is not a day of the trip (trip with a start date only): kept, never erased. */
  protected readonly otherDate = signal<string | null>(null);
  /** Validation message of the step form, shown instead of ignoring the submission. */
  protected readonly stepError = signal<string | null>(null);

  /** Day of the step: a date of the trip, or '' = « À planifier » (sent as `visitDate: null`, never a default date). */
  protected readonly stepForm = inject(NonNullableFormBuilder).group({
    day: [''],
    time: [''],
    meal: ['' as Meal | ''],
    durationMinutes: [null as number | null, [Validators.min(1), Validators.max(1440)]],
    notes: ['', [Validators.maxLength(NOTES_MAX)]],
  });

  protected readonly kindLabels = KIND_LABELS;
  protected readonly mealLabels = MEAL_LABELS;
  protected readonly meals = Object.keys(MEAL_LABELS) as Meal[];
  protected readonly profileLabels = PROFILE_LABELS;
  protected readonly preferenceLabels = PREFERENCE_LABELS;
  protected readonly themeLabels = THEME_LABELS;
  protected readonly standingLabels = STANDING_LABELS;
  protected readonly activityLabels = ACTIVITY_CATEGORY_LABELS;
  protected readonly priceRangeLabels = PRICE_RANGE_LABELS;
  /** Catalog prices (suggestions), always in MAD. */
  protected readonly amount = formatAmount;
  /** Currency of the server amounts (budget, days, steps): the trip currency once its rate is frozen, else MAD. */
  protected readonly currency = computed(() => this.budget()?.currency ?? 'MAD');
  /** Frozen rate of the trip, shown with its source (attribution required by ExchangeRate-API). */
  protected readonly exchange = computed(() => {
    const it = this.itinerary();
    const currency = this.budget()?.currency;
    if (!it || !currency || currency === 'MAD' || !it.exchangeRate || !it.exchangeRateDate) return null;
    return { currency, rate: it.exchangeRate, date: it.exchangeRateDate };
  });

  /** Exchange rate in French ("0,090582"), as published: up to 8 decimals. */
  protected rate(value: number): string {
    return formatRate(value);
  }

  /** An amount computed by the server, in its currency (never converted here). */
  protected money(value: number | null | undefined): string | null {
    return formatMoney(value, this.currency());
  }
  protected readonly day = formatDay;
  protected readonly duration = formatDuration;
  protected readonly unitLabel = priceUnitLabel;

  constructor() {
    effect(() => {
      this.tripId();
      untracked(() => this.load());
    });
    // Main destination of the trip (📍 chip, name of a trip saved before V11): never the city chosen for suggestions.
    const mainKey = computed(() => (this.itinerary() ? JSON.stringify([this.meta().destinationId]) : null));
    effect(() => {
      const key = mainKey();
      if (key === null) return;
      const [destinationId] = JSON.parse(key) as [number | null];
      untracked(() => this.loadMainDestination(destinationId));
    });
    // A chosen city that is no longer in the trip (stops changed): back to the default city.
    effect(() => {
      const chosen = this.selectedPlaceId();
      if (chosen !== null && this.itinerary() && !this.tripPlaces().some((p) => p.id === chosen)) this.selectedPlaceId.set(null);
    });
    // Suggestions of real restaurants and activities in the search city. Only reloaded when the city or the
    // preferences change, not after each change of a step; a new city cancels the requests of the previous one.
    const suggestionsKey = computed(() =>
      this.itinerary() ? JSON.stringify([this.searchPlace()?.id ?? null, this.meta().preferences]) : null,
    );
    toObservable(suggestionsKey)
      .pipe(
        filter((key): key is string => key !== null),
        switchMap((key) => {
          const [destinationId, preferences] = JSON.parse(key) as [number | null, string[]];
          return this.suggestions(destinationId, preferences);
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  /** Chooses the city of the suggestions and of the catalog search (« Ville » select). */
  protected selectPlace(event: Event): void {
    const id = Number((event.target as HTMLSelectElement).value);
    this.selectedPlaceId.set(this.tripPlaces().some((p) => p.id === id) ? id : null);
  }

  protected load(): void {
    const id = this.tripId();
    if (id === null) {
      this.showNotFound();
      return;
    }
    this.state.set({ status: 'loading' });
    this.itineraries.get(id).subscribe({
      next: (itinerary) => this.show(itinerary),
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && (error.status === 404 || error.status === 403)) this.showNotFound();
        else this.state.set({ status: 'error', message: errorMessage(error) });
      },
    });
  }

  protected selectDay(index: number): void {
    this.selectedDay.set(index);
    this.mapScope.set('day');
    // A step being added goes to the newly shown day; a step being edited belongs to the previous one: close it.
    const editor = this.editor();
    if (editor?.mode === 'add') this.stepForm.controls.day.setValue(this.currentDay()?.date ?? '');
    else if (editor) this.closeEditor();
  }

  protected targetLink(step: PlannedStep): (string | number)[] | null {
    const target = step.item.target;
    switch (step.meta.kind) {
      case 'destination':
        return ['/destinations', target.id];
      case 'accommodation':
        return ['/catalog/accommodations', target.id];
      case 'restaurant':
        return ['/catalog/restaurants', target.id];
      case 'activity':
        return ['/catalog/activities', target.id];
      case 'event':
        return ['/catalog/events', target.id];
    }
  }

  /** Width of a progress bar (display only): share of the planned amount already estimated, capped at 100 %. */
  protected usedShare(planned: number | null, estimated: number): number | null {
    if (planned === null) return null;
    if (planned <= 0) return estimated > 0 ? 1 : 0;
    return Math.min(estimated / planned, 1);
  }

  protected distance(km: number): string {
    return km < 1 ? `${Math.round(km * 1000)} m` : `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(km)} km`;
  }

  // ---------- Steps ----------

  protected startAdd(target: PickedTarget | null = null, meal: Meal | null = null): void {
    this.actionError.set(null);
    this.stepError.set(null);
    this.otherDate.set(null);
    const time = meal ? MEAL_TIMES[meal] : target?.kind === 'activity' ? '09:30' : '';
    // Day shown, or « À planifier » for the steps to plan and a trip without dates.
    this.stepForm.reset({ day: this.currentDay()?.date ?? '', time, meal: meal ?? '', durationMinutes: null, notes: '' });
    this.editor.set({ mode: 'add', target });
  }

  protected suggestRestaurant(r: Restaurant, meal: Meal): void {
    this.startAdd({ kind: 'restaurant', id: r.id, name: r.name, place: r.destination.city }, meal);
  }

  protected suggestActivity(a: Activity): void {
    this.startAdd({ kind: 'activity', id: a.id, name: a.name, place: a.destination.city });
    if (a.durationMinutes) this.stepForm.controls.durationMinutes.setValue(a.durationMinutes);
  }

  protected pick(target: PickedTarget): void {
    this.editor.set({ mode: 'add', target });
    if (target.kind === 'activity' && !this.stepForm.controls.time.value) this.stepForm.controls.time.setValue('09:30');
  }

  protected startEdit(step: PlannedStep): void {
    this.actionError.set(null);
    this.stepError.set(null);
    const date = step.item.visitDate;
    this.otherDate.set(date && !this.dates().includes(date) ? date : null);
    this.stepForm.reset({
      day: step.item.visitDate ?? '',
      time: step.meta.time ?? '',
      meal: step.meta.meal ?? '',
      durationMinutes: step.item.durationMinutes,
      notes: step.notes,
    });
    this.editor.set({ mode: 'edit', step });
  }

  protected chooseMeal(meal: Meal | ''): void {
    if (meal && !this.stepForm.controls.time.value) this.stepForm.controls.time.setValue(MEAL_TIMES[meal]);
  }

  protected closeEditor(): void {
    this.editor.set(null);
    this.stepError.set(null);
    this.otherDate.set(null);
  }

  protected saveStep(itinerary: Itinerary): void {
    const editor = this.editor();
    if (!editor) return;
    if (this.stepForm.invalid) {
      this.stepForm.markAllAsTouched();
      this.stepError.set('Corrigez les champs signalés avant d’enregistrer l’étape.');
      return;
    }
    this.stepError.set(null);
    const v = this.stepForm.getRawValue();
    if (editor.mode === 'add' && !editor.target) return;
    const kind: StepKind = editor.mode === 'add' ? editor.target!.kind : editor.step.meta.kind;
    const details = {
      visitDate: v.day || null,
      startTime: v.time || null,
      durationMinutes: v.durationMinutes || null,
      mealType: kind === 'restaurant' && v.meal ? v.meal : null,
      notes: v.notes.trim() || null,
    };
    let call: Observable<Itinerary>;
    let message: string;
    // Steps present before the add: a failed add is checked against them after the reload (no duplicate on retry).
    const before = new Set(itinerary.items.map((i) => i.id));
    if (editor.mode === 'add') {
      const target = editor.target!;
      const isDestination = target.kind === 'destination';
      const request: ItineraryItemRequest = { destinationId: isDestination ? target.id : null, listingId: isDestination ? null : target.id, ...details };
      call = this.itineraries.addItem(itinerary.id, request);
      message = `« ${target.name} » ajouté au programme.`;
    } else {
      const target = editor.step.item.target;
      const request: ItineraryItemRequest = {
        destinationId: target.type === 'DESTINATION' ? target.id : null,
        listingId: target.type === 'DESTINATION' ? null : target.id,
        ...details,
      };
      call = this.itineraries.updateItem(itinerary.id, editor.step.item.id, request);
      message = `« ${target.name} » modifié.`;
    }
    // One request only: the order is never changed here (no sort by date or time).
    // Day shown afterwards: the day of the step, or « À planifier » (index 0) for a step without a day of the trip.
    const day = this.dates().indexOf(v.day) + 1;
    const done = () => {
      this.closeEditor();
      this.selectedDay.set(day);
      this.keepSelectedDay();
    };
    this.run(call, message, done, (error) =>
      this.reloadAfterFailure(itinerary.id, errorMessage(error), (reloaded) => {
        // The add may have been saved although its answer failed (lost connection, timeout): then it is shown and the
        // editor is closed, so that sending it again cannot create a duplicate. A failed change of a step is kept
        // open: sending it again only rewrites the same step.
        if (editor.mode !== 'add' || !reloaded.items.some((i) => !before.has(i.id) && isTarget(i, editor.target!))) return;
        done();
        this.actionError.set(null);
        this.notice.set(`« ${editor.target!.name} » a bien été ajouté au programme, bien que la réponse du serveur ne soit pas arrivée.`);
      }),
    );
  }

  protected remove(itinerary: Itinerary, step: PlannedStep): void {
    this.run(this.itineraries.removeItem(itinerary.id, step.item.id), `« ${step.item.target.name} » a été retiré du programme.`);
  }

  /** Moves a step before or after its neighbour of the same day. */
  protected move(itinerary: Itinerary, day: PlannedDay, index: number, offset: -1 | 1): void {
    const neighbour = day.steps[index + offset];
    if (!neighbour) return;
    const ids = [...itinerary.items].sort((a, b) => a.position - b.position).map((i) => i.id);
    const a = ids.indexOf(day.steps[index].item.id);
    const b = ids.indexOf(neighbour.item.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    const name = day.steps[index].item.target.name;
    this.run(this.itineraries.reorder(itinerary.id, ids), `« ${name} » déplacé.`, undefined, (error) =>
      this.reloadAfterFailure(
        itinerary.id,
        `Le déplacement de « ${name} » n’a pas été enregistré : ${errorMessage(error)} L’ordre affiché est celui enregistré ; vous pouvez réessayer.`,
      ),
    );
  }

  protected deleteTrip(itinerary: Itinerary): void {
    this.busy.set(true);
    this.itineraries.delete(itinerary.id).subscribe({
      next: () => void this.router.navigate(['/itineraries']),
      error: (error: unknown) => {
        this.busy.set(false);
        this.confirmDelete.set(false);
        this.actionError.set(errorMessage(error));
      },
    });
  }

  private run(call: Observable<Itinerary>, success: string, after?: () => void, failed?: (error: unknown) => void): void {
    this.busy.set(true);
    this.actionError.set(null);
    this.notice.set(null);
    call.subscribe({
      next: (itinerary) => {
        this.busy.set(false);
        this.show(itinerary);
        this.notice.set(success);
        after?.();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        if (failed) failed(error);
        else this.actionError.set(errorMessage(error));
      },
    });
  }

  /**
   * After a failed change: shows the error, then reloads the trip so that the steps shown are the ones really saved.
   * If the reload fails too, the programme shown is kept, with the error.
   */
  private reloadAfterFailure(id: number, message: string, reloaded?: (itinerary: Itinerary) => void): void {
    this.actionError.set(message);
    this.busy.set(true);
    this.itineraries.get(id).subscribe({
      next: (itinerary) => {
        this.busy.set(false);
        this.show(itinerary);
        reloaded?.(itinerary);
      },
      error: () => this.busy.set(false),
    });
  }

  private show(itinerary: Itinerary): void {
    this.state.set({ status: 'ready', itinerary });
    this.title.setTitle(`${itinerary.title} · Programme · MoroccoTravelAI`);
    this.keepSelectedDay();
  }

  /** The selected day must be a day shown (e.g. after the last step to plan is moved): else the first day, or 0. */
  private keepSelectedDay(): void {
    const days = this.days();
    if (!days.some((d) => d.index === this.selectedDay())) this.selectedDay.set(days[0]?.index ?? 0);
  }

  private loadMainDestination(destinationId: number | null): void {
    if (destinationId === null) {
      this.destination.set(null);
      return;
    }
    this.destinationService.getById(destinationId).pipe(catchError(() => of(null))).subscribe((d) => this.destination.set(d));
  }

  /**
   * Restaurants and activities of one city. Returned as one stream so that `switchMap` cancels both when the city
   * changes: a late answer for a previous city can never replace the suggestions of the current one.
   */
  private suggestions(destinationId: number | null, preferences: readonly string[]): Observable<unknown> {
    if (destinationId === null) {
      this.restaurants.set({ status: 'ready', list: [] });
      this.activities.set({ status: 'ready', list: [] });
      return EMPTY;
    }
    const page = { page: 0, size: 50, sort: 'name,asc' };
    this.restaurants.set({ status: 'loading' });
    this.activities.set({ status: 'loading' });
    const restaurants = this.listings.restaurants({ destinationId }, { ...page, size: SUGGESTIONS, sort: 'averagePrice,asc' }).pipe(
      map((p): Suggestions<Restaurant> => ({ status: 'ready', list: p.content })),
      catchError((error: unknown) => of<Suggestions<Restaurant>>({ status: 'error', message: errorMessage(error) })),
      tap((s) => this.restaurants.set(s)),
    );
    const activities = this.listings.activities({ destinationId }, page).pipe(
      map((p): Suggestions<Activity> => {
        const preferred = preferences.length ? p.content.filter((a) => preferences.includes(a.activityCategory)) : p.content;
        return { status: 'ready', list: preferred.slice(0, SUGGESTIONS) };
      }),
      catchError((error: unknown) => of<Suggestions<Activity>>({ status: 'error', message: errorMessage(error) })),
      tap((s) => this.activities.set(s)),
    );
    return merge(restaurants, activities);
  }

  private showNotFound(): void {
    this.state.set({ status: 'not-found' });
    this.title.setTitle('Programme introuvable · MoroccoTravelAI');
  }
}

/** Whether a saved step points to the chosen catalog element (destination, or listing of any kind). */
function isTarget(item: ItineraryItem, target: PickedTarget): boolean {
  return item.target.id === target.id && (item.target.type === 'DESTINATION') === (target.kind === 'destination');
}
