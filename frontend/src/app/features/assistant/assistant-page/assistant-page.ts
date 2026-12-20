import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AssistantDay, AssistantPlan, AssistantPlanRequest, AssistantSaveRequest, AssistantStatus, AssistantStep, ListingKind } from '../../../core/api/assistant';
import { Destination } from '../../../core/api/destination';
import { errorMessage } from '../../../core/http/api-error';
import { formatAmount, formatDay, moroccoToday } from '../../catalog/shared/catalog-format';
import { DestinationService } from '../../destinations/data-access/destination.service';
import { MEAL_LABELS, Preference, PREFERENCE_LABELS, PROFILE_LABELS, PROFILE_TRAVELLERS, TravellerProfile } from '../../planner/planner-meta';
import { AssistantService } from '../data-access/assistant.service';

export const ASSISTANT_MAX_DAYS = 10;
const MESSAGE_MAX = 1000;

type StatusState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; value: AssistantStatus };
type DestinationOptions = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; list: Destination[] };

const LISTING_PATHS: Readonly<Record<ListingKind, string>> = {
  ACCOMMODATION: 'accommodations',
  RESTAURANT: 'restaurants',
  ACTIVITY: 'activities',
  EVENT: 'events',
};

export const KIND_LABELS: Readonly<Record<ListingKind, string>> = {
  ACCOMMODATION: 'Hébergement',
  RESTAURANT: 'Restaurant',
  ACTIVITY: 'Activité',
  EVENT: 'Événement',
};

/**
 * AI travel assistant: the traveller describes the trip, the server asks Claude for a day-by-day plan built only from
 * the real ACTIVE catalog, checks it (unknown listings removed, dates and costs recomputed from catalog prices) and
 * returns it. The traveller reviews it, removes or reorders steps, then saves it as a planner itinerary.
 * Nothing is simulated: when the AI is not configured or unavailable, the server's explicit message is shown.
 */
@Component({
  selector: 'mt-assistant-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './assistant-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class AssistantPage {
  private readonly assistant = inject(AssistantService);
  private readonly router = inject(Router);

  protected readonly profiles = Object.entries(PROFILE_LABELS) as [TravellerProfile, string][];
  protected readonly preferenceOptions = Object.entries(PREFERENCE_LABELS) as [Preference, string][];
  protected readonly mealLabels = MEAL_LABELS;
  protected readonly kindLabels = KIND_LABELS;
  protected readonly maxDays = ASSISTANT_MAX_DAYS;
  protected readonly messageMax = MESSAGE_MAX;
  protected readonly today = moroccoToday();
  protected readonly formatAmount = formatAmount;
  protected readonly formatDay = formatDay;

  protected readonly status = toSignal<StatusState, StatusState>(
    this.assistant.status().pipe(
      map((value): StatusState => ({ status: 'ready', value })),
      catchError((error: unknown) => of<StatusState>({ status: 'error', message: errorMessage(error) })),
    ),
    { initialValue: { status: 'loading' } },
  );

  protected readonly destinations = toSignal<DestinationOptions, DestinationOptions>(
    inject(DestinationService)
      .search({}, { page: 0, size: 100, sort: 'name,asc' })
      .pipe(
        map((page): DestinationOptions => ({ status: 'ready', list: page.content })),
        catchError((error: unknown) => of<DestinationOptions>({ status: 'error', message: errorMessage(error) })),
      ),
    { initialValue: { status: 'loading' } },
  );

  protected readonly form = inject(NonNullableFormBuilder).group({
    destinationId: [null as number | null, [Validators.required]],
    startDate: ['', [Validators.required]],
    days: [3 as number | null, [Validators.required, Validators.min(1), Validators.max(ASSISTANT_MAX_DAYS)]],
    profile: ['COUPLE' as TravellerProfile, [Validators.required]],
    travellers: [2 as number | null, [Validators.required, Validators.min(1), Validators.max(20)]],
    budget: [null as number | null, [Validators.min(0), Validators.max(9999999999.99)]],
    preferences: [[] as Preference[]],
    message: ['', [Validators.maxLength(MESSAGE_MAX)]],
  });

  protected readonly submitted = signal(false);
  protected readonly generating = signal(false);
  protected readonly generateError = signal('');
  /** Plan returned by the server, then edited locally (removed or reordered steps). */
  protected readonly plan = signal<AssistantPlan | null>(null);

  protected readonly title = signal('');
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');

  protected readonly available = computed(() => {
    const s = this.status();
    return s.status === 'ready' && s.value.available;
  });

  /** Total of the known step costs after the traveller's edits (catalog prices, computed by the server per step). */
  protected readonly total = computed(() =>
    (this.plan()?.days ?? []).reduce((sum, day) => sum + this.dayTotal(day), 0),
  );
  protected readonly overBudget = computed(() => {
    const plan = this.plan();
    return plan?.budget !== null && plan?.budget !== undefined && this.total() > plan.budget;
  });
  protected readonly stepCount = computed(() => (this.plan()?.days ?? []).reduce((n, d) => n + d.steps.length, 0));

  protected dayTotal(day: AssistantDay): number {
    return day.steps.reduce((sum, step) => sum + (step.estimatedCost ?? 0), 0);
  }

  protected listingLink(step: AssistantStep): string[] {
    return ['/catalog', LISTING_PATHS[step.type], String(step.listingId)];
  }

  protected time(value: string | null): string {
    return value ? value.slice(0, 5) : '';
  }

  protected isInvalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  protected onProfileChange(): void {
    const implied = PROFILE_TRAVELLERS[this.form.controls.profile.value];
    if (implied !== null) {
      this.form.controls.travellers.setValue(implied);
    }
  }

  protected travellersLocked(): boolean {
    return PROFILE_TRAVELLERS[this.form.controls.profile.value] !== null;
  }

  protected togglePreference(preference: Preference, checked: boolean): void {
    const current = this.form.controls.preferences.value;
    this.form.controls.preferences.setValue(
      checked ? [...current.filter((p) => p !== preference), preference] : current.filter((p) => p !== preference),
    );
  }

  protected hasPreference(preference: Preference): boolean {
    return this.form.controls.preferences.value.includes(preference);
  }

  protected generate(): void {
    this.submitted.set(true);
    this.generateError.set('');
    const startDate = this.form.controls.startDate.value;
    if (startDate && startDate < this.today) {
      this.form.controls.startDate.setErrors({ past: true });
    }
    if (this.form.invalid || !this.available() || this.generating()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const request: AssistantPlanRequest = {
      destinationId: v.destinationId!,
      startDate: v.startDate,
      days: v.days!,
      travelerProfile: v.profile,
      travelerCount: v.travellers,
      budget: v.budget,
      preferences: v.preferences,
      message: v.message.trim() || null,
    };
    this.generating.set(true);
    this.assistant.plan(request).subscribe({
      next: (plan) => {
        this.generating.set(false);
        this.plan.set(plan);
        this.saveError.set('');
        if (plan.status === 'PLAN') {
          this.title.set(`Séjour à ${plan.destination.name}`.slice(0, 150));
        }
      },
      error: (error: unknown) => {
        this.generating.set(false);
        this.generateError.set(errorMessage(error));
      },
    });
  }

  protected removeStep(dayNumber: number, index: number): void {
    this.updateDay(dayNumber, (steps) => steps.filter((_, i) => i !== index));
  }

  protected moveStep(dayNumber: number, index: number, delta: -1 | 1): void {
    this.updateDay(dayNumber, (steps) => {
      const target = index + delta;
      if (target < 0 || target >= steps.length) {
        return steps;
      }
      const copy = [...steps];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  }

  private updateDay(dayNumber: number, change: (steps: AssistantStep[]) => AssistantStep[]): void {
    this.plan.update((plan) =>
      plan
        ? { ...plan, days: plan.days.map((day) => (day.dayNumber === dayNumber ? { ...day, steps: change(day.steps) } : day)) }
        : plan,
    );
  }

  protected restart(): void {
    this.plan.set(null);
    this.saveError.set('');
  }

  protected onTitleInput(event: Event): void {
    this.title.set((event.target as HTMLInputElement).value);
  }

  /** Request saved by `POST /api/assistant/itineraries`, from the edited plan (exported for tests). */
  saveRequest(plan: AssistantPlan, title: string): AssistantSaveRequest {
    const v = this.form.getRawValue();
    const description = [plan.summary, plan.rationale].filter((t) => t.trim()).join('\n\n').slice(0, 2000) || null;
    return {
      itinerary: {
        title: title.trim(),
        description,
        startDate: plan.startDate,
        endDate: plan.endDate,
        travelerProfile: v.profile,
        travelerCount: plan.travelerCount,
        budget: plan.budget,
        mainDestinationId: plan.destination.id,
        preferences: v.preferences,
      },
      items: plan.days.flatMap((day) =>
        day.steps.map((step) => ({
          destinationId: null,
          listingId: step.listingId,
          visitDate: day.date,
          startTime: step.startTime ? step.startTime.slice(0, 5) : null,
          durationMinutes: step.durationMinutes,
          mealType: step.type === 'RESTAURANT' ? step.mealType : null,
          notes: step.note ? step.note.slice(0, 1000) : null,
        })),
      ),
    };
  }

  protected save(): void {
    const plan = this.plan();
    const title = this.title().trim();
    if (!plan || this.saving()) {
      return;
    }
    if (!title || title.length > 150) {
      this.saveError.set('Donnez un titre de 1 à 150 caractères à votre itinéraire.');
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.assistant.save(this.saveRequest(plan, title)).subscribe({
      next: (itinerary) => {
        this.saving.set(false);
        void this.router.navigate(['/planner', itinerary.id]);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.saveError.set(errorMessage(error));
      },
    });
  }
}
