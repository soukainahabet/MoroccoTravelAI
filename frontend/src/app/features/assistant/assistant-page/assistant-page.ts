import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, EMPTY, map, of, Subject, switchMap } from 'rxjs';

import { AssistantEstimateRequest, AssistantPlan, AssistantPlanRequest, AssistantSaveRequest, AssistantStatus, AssistantStep, ListingKind } from '../../../core/api/assistant';
import { BudgetCategory, CurrencyCode, MAX_TRIP_DAYS, Standing, TravelTheme as ApiTravelTheme } from '../../../core/api/itinerary';
import { Destination } from '../../../core/api/destination';
import { errorMessage } from '../../../core/http/api-error';
import { formatDay, formatMoney, formatRate, moroccoToday } from '../../catalog/shared/catalog-format';
import { DestinationService } from '../../destinations/data-access/destination.service';
import { BUDGET_INPUT_MAX, CURRENCY_LABELS, MEAL_LABELS, Preference, PREFERENCE_LABELS, PROFILE_LABELS, PROFILE_TRAVELLERS, STANDING_LABELS, THEME_LABELS, TravellerProfile } from '../../planner/planner-meta';
import { AssistantService } from '../data-access/assistant.service';

/** Same limit as the planner and the server: 1 to 14 days. */
export const ASSISTANT_MAX_DAYS = MAX_TRIP_DAYS;
const MESSAGE_MAX = 1000;

type StatusState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; value: AssistantStatus };
type DestinationOptions = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; list: Destination[] };

const LISTING_PATHS: Readonly<Record<ListingKind, string>> = {
  ACCOMMODATION: 'accommodations',
  RESTAURANT: 'restaurants',
  ACTIVITY: 'activities',
  EVENT: 'events',
};

const ENVELOPE_LABELS: Readonly<Record<BudgetCategory, string>> = {
  ACCOMMODATION: 'Hébergement',
  FOOD: 'Restauration',
  TRANSPORT_AND_VISITS: 'Transport et visites',
};

type EstimateResult = { ok: true; plan: AssistantPlan } | { ok: false; message: string };

/** The plan shown and the server's re-check made just before saving, when an amount or the rate differs. */
export interface RateChange {
  before: AssistantPlan;
  after: AssistantPlan;
}

/** Amounts compared before saving: rate, budget, spending, envelopes, days and steps (all computed by the server). */
function amounts(plan: AssistantPlan): string {
  const b = plan.budgetBreakdown;
  return JSON.stringify([
    plan.currency, plan.exchangeRate, plan.budget, plan.estimatedTotal, plan.withinBudget,
    b && [b.budget, b.estimatedSpent, b.remaining, b.envelopes.map((e) => [e.category, e.planned, e.estimated])],
    plan.days.map((d) => [d.estimatedCost, d.steps.map((s) => [s.listingId, s.unitPrice, s.estimatedCost])]),
  ]);
}

export const KIND_LABELS: Readonly<Record<ListingKind, string>> = {
  ACCOMMODATION: 'Hébergement',
  RESTAURANT: 'Restaurant',
  ACTIVITY: 'Activité',
  EVENT: 'Événement',
};

/**
 * AI travel assistant: the traveller describes the trip, the server asks Claude for a day-by-day plan built only from
 * the real ACTIVE catalog, checks it (unknown listings removed, dates recomputed, quality issues reported) and
 * returns it with the same budget as a saved itinerary. The traveller reviews it, removes or reorders steps (the
 * server re-checks the edited plan and recomputes every amount: nothing is computed here), then saves it as a planner
 * itinerary with the parameters the plan was generated with.
 * Currencies: the budget is typed in the chosen currency and every amount comes back from the server in it (the
 * server converts with one rate per answer; no rate is ever sent from here). Before saving, the plan is re-checked
 * at the current rate: if an amount changed, the old and new values are shown and nothing is saved without an
 * explicit confirmation.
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
  /** Edited plans to re-check; switchMap keeps only the answer for the latest edit, null cancels a pending one. */
  private readonly edits = new Subject<AssistantPlan | null>();

  protected readonly profiles = Object.entries(PROFILE_LABELS) as [TravellerProfile, string][];
  protected readonly preferenceOptions = Object.entries(PREFERENCE_LABELS) as [Preference, string][];
  protected readonly mealLabels = MEAL_LABELS;
  protected readonly kindLabels = KIND_LABELS;
  protected readonly envelopeLabels = ENVELOPE_LABELS;
  protected readonly maxDays = ASSISTANT_MAX_DAYS;
  protected readonly budgetMax = BUDGET_INPUT_MAX;
  protected readonly currencyOptions = Object.entries(CURRENCY_LABELS) as [CurrencyCode, string][];
  protected readonly themeOptions = Object.entries(THEME_LABELS) as [ApiTravelTheme, string][];
  protected readonly standingOptions = Object.entries(STANDING_LABELS) as [Standing, string][];
  protected readonly formatRate = formatRate;
  protected readonly formatMoney = formatMoney;
  protected readonly messageMax = MESSAGE_MAX;
  protected readonly today = moroccoToday();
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
    budget: [null as number | null, [Validators.min(0), Validators.max(BUDGET_INPUT_MAX)]],
    currency: ['MAD' as CurrencyCode],
    preferences: [[] as Preference[]],
    // Optional criteria (P1.c): null = not chosen, the server keeps its historical catalog order.
    theme: [null as ApiTravelTheme | null],
    standing: [null as Standing | null],
    message: ['', [Validators.maxLength(MESSAGE_MAX)]],
  });

  protected readonly submitted = signal(false);
  protected readonly generating = signal(false);
  protected readonly generateError = signal('');
  /** Plan returned by the server; after an edit, replaced by the server's re-check of the edited plan. */
  protected readonly plan = signal<AssistantPlan | null>(null);
  /** An edit is being re-checked: the amounts shown are those of the previous version. */
  protected readonly estimating = signal(false);
  protected readonly estimateError = signal('');

  protected readonly title = signal('');
  /** From the re-check before saving to the end of the save: blocks a second save and any edit. */
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');
  /** Amounts changed at the current rate: waits for the traveller's confirmation, nothing is saved meanwhile. */
  protected readonly rateChange = signal<RateChange | null>(null);
  /** Currency selected in the form (labels and hints). */
  protected readonly currency = toSignal(this.form.controls.currency.valueChanges, { initialValue: this.form.controls.currency.value });
  protected readonly standing = toSignal(this.form.controls.standing.valueChanges, { initialValue: this.form.controls.standing.value });

  protected readonly available = computed(() => {
    const s = this.status();
    return s.status === 'ready' && s.value.available;
  });

  protected readonly stepCount = computed(() => (this.plan()?.days ?? []).reduce((n, d) => n + d.steps.length, 0));
  /** Information of the plan shown (from its last server answer); absent from an older server's answer. */
  protected readonly advisories = computed(() => this.plan()?.advisories ?? []);
  /** Server warnings: plan adjustments, then the budget's own warnings (nights, unknown prices). */
  protected readonly allWarnings = computed(() => {
    const plan = this.plan();
    return plan ? [...plan.warnings, ...(plan.budgetBreakdown?.warnings ?? [])] : [];
  });

  constructor() {
    this.edits
      .pipe(
        switchMap((edited) =>
          edited === null ? EMPTY : this.assistant.estimate(this.estimateRequest(edited)).pipe(
            map((plan): EstimateResult => ({ ok: true, plan })),
            catchError((error: unknown) => of<EstimateResult>({ ok: false, message: errorMessage(error) })),
          ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((result) => {
        this.estimating.set(false);
        if (result.ok) {
          this.plan.set(result.plan);
        } else {
          this.estimateError.set(`Les montants n’ont pas pu être recalculés : ${result.message}`);
        }
      });
  }

  /** Amount computed by the server, in the plan's currency (never converted here). */
  protected money(value: number | null | undefined, plan: AssistantPlan): string | null {
    return formatMoney(value, plan.currency ?? 'MAD');
  }

  /** Old and new values shown before confirming a save at the current rate. */
  protected readonly changeRows = computed(() => {
    const change = this.rateChange();
    if (!change) return [];
    const { before, after } = change;
    const rate = (p: AssistantPlan) => (p.exchangeRate ? `1 MAD = ${formatRate(p.exchangeRate)} ${p.currency}` : '—');
    const rows = [
      { label: 'Taux de change', before: rate(before), after: rate(after) },
      { label: 'Budget', before: this.money(before.budget, before) ?? 'Non précisé', after: this.money(after.budget, after) ?? 'Non précisé' },
      { label: 'Coût estimé', before: this.money(before.estimatedTotal, before)!, after: this.money(after.estimatedTotal, after)! },
    ];
    for (const e of before.budgetBreakdown?.envelopes ?? []) {
      const next = after.budgetBreakdown?.envelopes.find((x) => x.category === e.category);
      const share = (p: AssistantPlan, estimated: number | undefined, planned: number | null | undefined) =>
        `${this.money(estimated, p) ?? '—'}${planned === null || planned === undefined ? '' : ` / ${this.money(planned, p)}`}`;
      rows.push({
        label: ENVELOPE_LABELS[e.category],
        before: share(before, e.estimated, e.planned),
        after: share(after, next?.estimated, next?.planned),
      });
    }
    return rows;
  });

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
      budget: v.budget === null ? null : Math.round(v.budget * 100) / 100,
      currency: v.currency,
      preferences: v.preferences,
      message: v.message.trim() || null,
      // Kept in the plan's `parameters`: the re-checks and the save use those, never this form.
      theme: v.theme ?? null,
      standing: v.standing ?? null,
    };
    this.generating.set(true);
    this.cancelEstimate();
    this.assistant.plan(request).subscribe({
      next: (plan) => {
        this.generating.set(false);
        this.plan.set(plan);
        this.saveError.set('');
        this.estimateError.set('');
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

  /** Applies the edit at once, then asks the server to re-check the plan and recompute every amount. */
  private updateDay(dayNumber: number, change: (steps: AssistantStep[]) => AssistantStep[]): void {
    const plan = this.plan();
    if (!plan || this.saving()) {
      return;
    }
    this.rateChange.set(null); // compared with the plan before this edit: obsolete
    const edited = { ...plan, days: plan.days.map((day) => (day.dayNumber === dayNumber ? { ...day, steps: change(day.steps) } : day)) };
    this.plan.set(edited);
    this.estimating.set(true);
    this.estimateError.set('');
    this.edits.next(edited);
  }

  /** Request re-checked by `POST /api/assistant/estimate` (exported for tests). */
  estimateRequest(plan: AssistantPlan): AssistantEstimateRequest {
    return {
      parameters: plan.parameters,
      summary: plan.summary,
      rationale: plan.rationale,
      days: plan.days.map((day) => ({
        dayNumber: day.dayNumber,
        title: day.title,
        steps: day.steps.map((step) => ({
          listingId: step.listingId,
          startTime: step.startTime ? step.startTime.slice(0, 5) : null,
          durationMinutes: step.durationMinutes,
          mealType: step.type === 'RESTAURANT' ? step.mealType : null,
          note: step.note,
        })),
      })),
    };
  }

  private cancelEstimate(): void {
    this.edits.next(null);
    this.estimating.set(false);
  }

  protected restart(): void {
    this.cancelEstimate();
    this.plan.set(null);
    this.rateChange.set(null);
    this.saveError.set('');
    this.estimateError.set('');
  }

  protected onTitleInput(event: Event): void {
    this.title.set((event.target as HTMLInputElement).value);
  }

  /**
   * Request saved by `POST /api/assistant/itineraries`, from the edited plan and the parameters it was generated with
   * (never the form, which may have changed since) (exported for tests).
   */
  saveRequest(plan: AssistantPlan, title: string): AssistantSaveRequest {
    const used = plan.parameters;
    const description = [plan.summary, plan.rationale].filter((t) => t.trim()).join('\n\n').slice(0, 2000) || null;
    return {
      itinerary: {
        title: title.trim(),
        description,
        startDate: plan.startDate,
        endDate: plan.endDate,
        travelerProfile: used.travelerProfile,
        travelerCount: used.travelerCount ?? plan.travelerCount,
        // Typed amount and its currency: the server freezes its own current rate (never one sent from here).
        budget: used.budget,
        currency: used.currency ?? 'MAD',
        // Theme and standing the plan was generated with (null: not chosen).
        theme: used.theme ?? null,
        standing: used.standing ?? null,
        mainDestinationId: used.destinationId,
        preferences: used.preferences,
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

  /**
   * Re-checks the plan at the current rate (`/estimate`), then saves it at once if nothing changed; otherwise shows
   * the old and new amounts and waits for {@link confirmRateChange}. Never saves twice, never saves silently.
   */
  protected save(): void {
    const plan = this.plan();
    const title = this.title().trim();
    if (!plan || this.saving() || this.estimating() || this.rateChange()) {
      return;
    }
    if (!title || title.length > 150) {
      this.saveError.set('Donnez un titre de 1 à 150 caractères à votre itinéraire.');
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.assistant.estimate(this.estimateRequest(plan)).subscribe({
      next: (current) => {
        if (amounts(current) === amounts(plan)) {
          this.store(plan, title);
        } else {
          this.saving.set(false);
          this.rateChange.set({ before: plan, after: current });
        }
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.saveError.set(`Le programme n’a pas pu être vérifié avant l’enregistrement : ${errorMessage(error)}`);
      },
    });
  }

  /** The traveller accepts the amounts at the current rate: they replace the plan shown, then it is saved. */
  protected confirmRateChange(): void {
    const change = this.rateChange();
    const title = this.title().trim();
    if (!change || this.saving()) {
      return;
    }
    this.rateChange.set(null);
    this.plan.set(change.after);
    this.saving.set(true);
    this.saveError.set('');
    this.store(change.after, title);
  }

  /** Keeps the plan as it was shown; nothing is saved. */
  protected cancelRateChange(): void {
    if (!this.saving()) {
      this.rateChange.set(null);
    }
  }

  private store(plan: AssistantPlan, title: string): void {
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
