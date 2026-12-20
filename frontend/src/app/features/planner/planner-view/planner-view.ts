import { HttpErrorResponse } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, Observable, of, switchMap } from 'rxjs';

import { Destination } from '../../../core/api/destination';
import { Itinerary, ItineraryItemRequest } from '../../../core/api/itinerary';
import { Activity, ACTIVITY_CATEGORY_LABELS, PRICE_RANGE_LABELS, Restaurant } from '../../../core/api/listing';
import { errorMessage } from '../../../core/http/api-error';
import { formatAmount, formatDay } from '../../catalog/shared/catalog-format';
import { ListingService } from '../../catalog/data-access/listing.service';
import { DestinationService } from '../../destinations/data-access/destination.service';
import { formatDuration } from '../../destinations/destination-detail/detail-format';
import { ItineraryService } from '../../itineraries/data-access/itinerary.service';
import { parseId } from '../../itineraries/itinerary-format';
import { PickedTarget, TargetPicker } from '../../itineraries/target-picker/target-picker';
import { MapPoint } from '../../map/map-data';
import { MapView } from '../../map/map-view/map-view';
import { Meal, MEAL_LABELS, MEAL_TIMES, NOTES_MAX, PREFERENCE_LABELS, PROFILE_LABELS, StepKind, tripOf, TripMeta } from '../planner-meta';
import { chronologicalOrder, isLocated, PlannedDay, PlannedStep, planDays, priceUnitLabel, tripDates } from '../planner-model';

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

/**
 * `/planner/:id`: day-by-day programme of a trip. Steps are real catalog elements, placed on a day with a time
 * (and a meal for restaurants); costs come from the published prices, distances from the real coordinates, and
 * the selected day is drawn on the map. Every change is saved at once through `/api/itineraries`.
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
    return itinerary ? planDays(itinerary, this.meta()) : [];
  });
  protected readonly currentDay = computed(() => this.days().find((d) => d.index === this.selectedDay()) ?? this.days()[0] ?? null);
  protected readonly dates = computed(() => {
    const it = this.itinerary();
    return it ? tripDates(it.startDate, it.endDate) : [];
  });

  protected readonly budget = computed(() => {
    const days = this.days();
    const spent = days.reduce((sum, d) => sum + d.total, 0);
    const unknown = days.reduce((sum, d) => sum + d.unknownPrices, 0);
    const total = this.meta().budget;
    const datedDays = days.filter((d) => d.index > 0).length;
    return {
      total,
      spent,
      unknown,
      remaining: total === null ? null : total - spent,
      perDay: total === null || datedDays === 0 ? null : total / datedDays,
      ratio: total ? Math.min(spent / total, 1) : null,
      over: total !== null && spent > total,
    };
  });

  protected readonly destination = signal<Destination | null>(null);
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

  protected readonly stepForm = inject(NonNullableFormBuilder).group({
    day: ['', [Validators.required]],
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
  protected readonly activityLabels = ACTIVITY_CATEGORY_LABELS;
  protected readonly priceRangeLabels = PRICE_RANGE_LABELS;
  protected readonly amount = formatAmount;
  protected readonly day = formatDay;
  protected readonly duration = formatDuration;
  protected readonly unitLabel = priceUnitLabel;

  constructor() {
    effect(() => {
      this.tripId();
      untracked(() => this.load());
    });
    // Destination of the trip and suggestions of real restaurants and activities there.
    // Only reloaded when the destination or the preferences change, not after each change of a step.
    const suggestionsKey = computed(() =>
      this.itinerary() ? JSON.stringify([this.meta().destinationId, this.meta().preferences]) : null,
    );
    effect(() => {
      const key = suggestionsKey();
      if (key === null) return;
      const [destinationId, preferences] = JSON.parse(key) as [number | null, string[]];
      untracked(() => this.loadSuggestions(destinationId, preferences));
    });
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

  protected distance(km: number): string {
    return km < 1 ? `${Math.round(km * 1000)} m` : `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(km)} km`;
  }

  // ---------- Steps ----------

  protected startAdd(target: PickedTarget | null = null, meal: Meal | null = null): void {
    this.actionError.set(null);
    const day = this.currentDay();
    const time = meal ? MEAL_TIMES[meal] : target?.kind === 'activity' ? '09:30' : '';
    this.stepForm.reset({ day: day?.date ?? this.dates()[0] ?? '', time, meal: meal ?? '', durationMinutes: null, notes: '' });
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

  protected saveStep(itinerary: Itinerary): void {
    const editor = this.editor();
    if (!editor || this.stepForm.invalid) {
      this.stepForm.markAllAsTouched();
      return;
    }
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
    // Then put the day back in chronological order (one more request only when the order changes).
    const day = this.dates().indexOf(v.day) + 1;
    this.run(call.pipe(switchMap((saved) => this.sortByTime(saved))), message, () => {
      this.editor.set(null);
      if (day > 0) this.selectedDay.set(day);
    });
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
    this.run(this.itineraries.reorder(itinerary.id, ids), `« ${day.steps[index].item.target.name} » déplacé.`);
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

  private sortByTime(itinerary: Itinerary): Observable<Itinerary> {
    const current = [...itinerary.items].sort((a, b) => a.position - b.position).map((i) => i.id);
    const sorted = chronologicalOrder(itinerary.items);
    return sorted.join() === current.join() ? of(itinerary) : this.itineraries.reorder(itinerary.id, sorted);
  }

  private run(call: Observable<Itinerary>, success: string, after?: () => void): void {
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
        this.actionError.set(errorMessage(error));
      },
    });
  }

  private show(itinerary: Itinerary): void {
    this.state.set({ status: 'ready', itinerary });
    this.title.setTitle(`${itinerary.title} · Programme · MoroccoTravelAI`);
    const days = tripDates(itinerary.startDate, itinerary.endDate).length;
    if (this.selectedDay() > days) this.selectedDay.set(days > 0 ? 1 : 0);
  }

  private loadSuggestions(destinationId: number | null, preferences: readonly string[]): void {
    if (destinationId === null) {
      this.destination.set(null);
      this.restaurants.set({ status: 'ready', list: [] });
      this.activities.set({ status: 'ready', list: [] });
      return;
    }
    this.destinationService.getById(destinationId).pipe(catchError(() => of(null))).subscribe((d) => this.destination.set(d));
    const page = { page: 0, size: 50, sort: 'name,asc' };
    this.restaurants.set({ status: 'loading' });
    this.listings
      .restaurants({ destinationId }, { ...page, size: SUGGESTIONS, sort: 'averagePrice,asc' })
      .pipe(
        map((p): Suggestions<Restaurant> => ({ status: 'ready', list: p.content })),
        catchError((error: unknown) => of<Suggestions<Restaurant>>({ status: 'error', message: errorMessage(error) })),
      )
      .subscribe((s) => this.restaurants.set(s));
    this.activities.set({ status: 'loading' });
    this.listings
      .activities({ destinationId }, page)
      .pipe(
        map((p): Suggestions<Activity> => {
          const preferred = preferences.length ? p.content.filter((a) => preferences.includes(a.activityCategory)) : p.content;
          return { status: 'ready', list: preferred.slice(0, SUGGESTIONS) };
        }),
        catchError((error: unknown) => of<Suggestions<Activity>>({ status: 'error', message: errorMessage(error) })),
      )
      .subscribe((s) => this.activities.set(s));
  }

  private showNotFound(): void {
    this.state.set({ status: 'not-found' });
    this.title.setTitle('Programme introuvable · MoroccoTravelAI');
  }
}
