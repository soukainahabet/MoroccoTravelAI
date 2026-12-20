import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';

import {
  LISTING_TYPE_LABELS,
  ListingRequest,
  ListingRequestBase,
  ListingType,
  MediaTarget,
  OpeningHoursRequest,
} from '../../../core/api/admin';
import {
  Accommodation,
  ACCOMMODATION_TYPE_LABELS,
  AccommodationType,
  Activity,
  ACTIVITY_CATEGORY_LABELS,
  ActivityCategory,
  DayOfWeek,
  EVENT_CATEGORY_LABELS,
  EventCategory,
  ListingStatus,
  PRICE_RANGE_LABELS,
  PriceRange,
  Restaurant,
  TravelEvent,
} from '../../../core/api/listing';
import { errorMessage } from '../../../core/http/api-error';
import { DAY_LABELS } from '../../catalog/shared/catalog-format';
import { AdminCatalogService, AnyListing, LISTING_RESOURCES, listingTypeOf } from '../data-access/admin-catalog.service';
import { AdminDestinationService } from '../data-access/admin-destination.service';
import { MediaManager } from '../media/media-manager';
import { AdminAlert, Notice } from '../shared/admin-alert';
import {
  amount,
  applyFieldErrors,
  FIELD_CLASS,
  fieldError,
  focusFirstInvalid,
  integer,
  numberOrNull,
  parseId,
  requiredText,
  textOrNull,
  time,
  timeOrNull,
  urlValidators,
} from '../shared/admin-form';

/** Backend limit of opening hours slots per restaurant. */
export const MAX_OPENING_HOURS = 28;

/** Controls of each listing type (the others are disabled, hence neither validated nor sent). */
const TYPE_CONTROLS: Readonly<Record<ListingType, readonly string[]>> = {
  ACCOMMODATION: ['accommodationType', 'starRating', 'pricePerNight', 'checkInTime', 'checkOutTime'],
  RESTAURANT: ['cuisine', 'priceRange', 'averagePrice', 'openingHours'],
  ACTIVITY: ['activityCategory', 'durationMinutes', 'price'],
  EVENT: ['eventCategory', 'startDate', 'endDate', 'startTime', 'price'],
};
const ALL_TYPE_CONTROLS = [...new Set(Object.values(TYPE_CONTROLS).flat())];

type OpeningHoursGroup = FormGroup<{
  dayOfWeek: FormControl<DayOfWeek>;
  opensAt: FormControl<string>;
  closesAt: FormControl<string>;
}>;

/** End date not before the start date (event). */
function datesInOrder(group: AbstractControl): ValidationErrors | null {
  const start = group.get('startDate');
  const end = group.get('endDate');
  return start?.enabled && start.value && end?.value && end.value < start.value ? { dateOrder: true } : null;
}

/** A slot cannot open and close at the same time. */
function distinctTimes(group: AbstractControl): ValidationErrors | null {
  const opens = group.get('opensAt')?.value as string;
  const closes = group.get('closesAt')?.value as string;
  return opens && closes && opens.slice(0, 5) === closes.slice(0, 5) ? { sameTimes: true } : null;
}

/** Two slots of the same day cannot start at the same time (backend rule). */
function noDuplicateSlots(array: AbstractControl): ValidationErrors | null {
  const seen = new Set<string>();
  for (const slot of (array as FormArray<OpeningHoursGroup>).getRawValue()) {
    if (!slot.opensAt) continue;
    const key = `${slot.dayOfWeek}-${slot.opensAt.slice(0, 5)}`;
    if (seen.has(key)) return { duplicateSlot: true };
    seen.add(key);
  }
  return array.value.length > MAX_OPENING_HOURS ? { tooMany: true } : null;
}

/** `/admin/catalog/new/:resource` and `/admin/catalog/:resource/:id/edit`: a listing of any type, with its media. */
@Component({
  selector: 'mt-listing-admin-form',
  imports: [ReactiveFormsModule, RouterLink, MediaManager, AdminAlert],
  templateUrl: './listing-admin-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ListingAdminForm {
  /** Route params: `accommodations`, `restaurants`, `activities` or `events`, and the id on the edit page. */
  readonly resource = input<string>();
  readonly id = input<string>();

  private readonly catalog = inject(AdminCatalogService);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly location = inject(Location);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly type = computed(() => listingTypeOf(this.resource()));
  protected readonly editing = computed(() => this.id() !== undefined);
  protected readonly listingId = computed(() => parseId(this.id()));
  protected readonly loadState = signal<'loading' | 'ready' | 'not-found' | 'error'>('ready');
  protected readonly loadError = signal('');
  protected readonly loadedName = signal('');
  protected readonly mediaTarget = computed<MediaTarget | null>(() => {
    const id = this.listingId();
    return this.editing() && id !== null && this.loadState() === 'ready' ? { kind: 'listing', id } : null;
  });

  protected readonly destinationOptions = toSignal(
    inject(AdminDestinationService).options().pipe(catchError(() => of(null))),
    { initialValue: undefined },
  );

  protected readonly fieldClass = FIELD_CLASS;
  protected readonly typeLabels = LISTING_TYPE_LABELS;
  protected readonly accommodationTypes = ACCOMMODATION_TYPE_LABELS;
  protected readonly activityCategories = ACTIVITY_CATEGORY_LABELS;
  protected readonly eventCategories = EVENT_CATEGORY_LABELS;
  protected readonly priceRanges = PRICE_RANGE_LABELS;
  protected readonly dayLabels = DAY_LABELS;
  protected readonly days = Object.keys(DAY_LABELS) as DayOfWeek[];
  protected readonly maxSlots = MAX_OPENING_HOURS;
  protected readonly keys = Object.keys as <T extends object>(o: T) => (keyof T)[];

  protected readonly form = this.fb.group(
    {
      destinationId: [null as number | null, Validators.required],
      name: ['', [...requiredText, Validators.maxLength(150)]],
      description: ['', [...requiredText, Validators.maxLength(5000)]],
      address: ['', Validators.maxLength(255)],
      latitude: [null as number | null, [Validators.min(-90), Validators.max(90)]],
      longitude: [null as number | null, [Validators.min(-180), Validators.max(180)]],
      imageUrl: ['', urlValidators],
      status: ['ACTIVE' as ListingStatus],
      // Accommodation
      accommodationType: ['' as AccommodationType | '', Validators.required],
      starRating: [null as number | null, [Validators.min(1), Validators.max(5), integer]],
      pricePerNight: [null as number | null, [Validators.min(0), amount]],
      checkInTime: ['', time],
      checkOutTime: ['', time],
      // Restaurant
      cuisine: ['', Validators.maxLength(100)],
      priceRange: ['' as PriceRange | ''],
      averagePrice: [null as number | null, [Validators.min(0), amount]],
      openingHours: this.fb.array<OpeningHoursGroup>([], noDuplicateSlots),
      // Activity
      activityCategory: ['' as ActivityCategory | '', Validators.required],
      durationMinutes: [null as number | null, [Validators.min(1), Validators.max(10080), integer]],
      // Activity and event
      price: [null as number | null, [Validators.min(0), amount]],
      // Event
      eventCategory: ['' as EventCategory | '', Validators.required],
      startDate: ['', Validators.required],
      endDate: ['', Validators.required],
      startTime: ['', time],
    },
    { validators: datesInOrder },
  );

  protected readonly submitting = signal(false);
  protected readonly notice = signal<Notice | null>(null);
  protected readonly error = fieldError;

  constructor() {
    effect(() => {
      const type = this.type();
      if (type) {
        this.enableControlsOf(type);
      }
      if (type && this.editing()) {
        this.load();
      }
    });
  }

  protected get slots(): FormArray<OpeningHoursGroup> {
    return this.form.controls.openingHours;
  }

  protected addSlot(slot: Partial<OpeningHoursRequest> = {}): void {
    this.slots.push(
      this.fb.group(
        {
          dayOfWeek: [slot.dayOfWeek ?? ('MONDAY' as DayOfWeek), Validators.required],
          opensAt: [timeOrNull(slot.opensAt) ?? '', [Validators.required, time]],
          closesAt: [timeOrNull(slot.closesAt) ?? '', [Validators.required, time]],
        },
        { validators: distinctTimes },
      ),
    );
  }

  protected removeSlot(index: number): void {
    this.slots.removeAt(index);
  }

  /** Message of a slot (its own fields, then the slot as a whole). */
  protected slotError(slot: OpeningHoursGroup): string | null {
    const opens = fieldError(slot.controls.opensAt, 'L’heure d’ouverture');
    const closes = fieldError(slot.controls.closesAt, 'L’heure de fermeture');
    if (opens || closes) return opens ?? closes;
    if (slot.hasError('sameTimes') && (slot.touched || slot.dirty)) return 'L’ouverture et la fermeture doivent être différentes.';
    return null;
  }

  protected load(): void {
    const type = this.type();
    const id = this.listingId();
    if (!type || id === null) {
      this.loadState.set('not-found');
      return;
    }
    this.loadState.set('loading');
    this.catalog.get(type, id).subscribe({
      next: (listing) => {
        this.fill(type, listing);
        this.loadState.set('ready');
      },
      error: (error: unknown) => {
        this.loadError.set(errorMessage(error));
        this.loadState.set(error instanceof HttpErrorResponse && error.status === 404 ? 'not-found' : 'error');
      },
    });
  }

  protected submit(): void {
    const type = this.type();
    if (!type) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => focusFirstInvalid(this.host.nativeElement));
      return;
    }
    const request = this.request(type);
    const id = this.listingId();
    const editing = this.editing() && id !== null;
    const call = editing ? this.catalog.update(type, id, request) : this.catalog.create(type, request);
    this.submitting.set(true);
    this.notice.set(null);
    call.subscribe({
      next: (saved) => {
        this.submitting.set(false);
        if (editing) {
          this.fill(type, saved);
          this.notice.set({ kind: 'success', message: 'Les modifications ont été enregistrées.' });
        } else {
          void this.router.navigate(['/admin/catalog', LISTING_RESOURCES[type], saved.id, 'edit'], { state: { created: true } });
        }
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        const unmatched = applyFieldErrors(this.form, error);
        if (unmatched === null || unmatched.length > 0) {
          // 409 duplicate name, 404 unknown destination, 400 business rule (dates, opening hours)…
          this.notice.set({ kind: 'error', message: unmatched?.join(' ') || errorMessage(error) });
        } else {
          setTimeout(() => focusFirstInvalid(this.host.nativeElement));
        }
      },
    });
  }

  private enableControlsOf(type: ListingType): void {
    for (const name of ALL_TYPE_CONTROLS) {
      const control = this.form.get(name)!;
      if (TYPE_CONTROLS[type].includes(name)) {
        control.enable({ emitEvent: false });
      } else {
        control.disable({ emitEvent: false });
      }
    }
    this.form.updateValueAndValidity();
  }

  private request(type: ListingType): ListingRequest {
    const v = this.form.getRawValue();
    const base: ListingRequestBase = {
      destinationId: v.destinationId!,
      name: v.name.trim(),
      description: v.description.trim(),
      address: textOrNull(v.address),
      latitude: numberOrNull(v.latitude),
      longitude: numberOrNull(v.longitude),
      imageUrl: textOrNull(v.imageUrl),
      status: v.status,
    };
    switch (type) {
      case 'ACCOMMODATION':
        return {
          ...base,
          accommodationType: v.accommodationType as AccommodationType,
          starRating: numberOrNull(v.starRating),
          pricePerNight: numberOrNull(v.pricePerNight),
          checkInTime: timeOrNull(v.checkInTime),
          checkOutTime: timeOrNull(v.checkOutTime),
        };
      case 'RESTAURANT':
        return {
          ...base,
          cuisine: textOrNull(v.cuisine),
          priceRange: v.priceRange || null,
          averagePrice: numberOrNull(v.averagePrice),
          openingHours: v.openingHours.map((s) => ({ dayOfWeek: s.dayOfWeek, opensAt: s.opensAt.slice(0, 5), closesAt: s.closesAt.slice(0, 5) })),
        };
      case 'ACTIVITY':
        return {
          ...base,
          activityCategory: v.activityCategory as ActivityCategory,
          durationMinutes: numberOrNull(v.durationMinutes),
          price: numberOrNull(v.price),
        };
      case 'EVENT':
        return {
          ...base,
          eventCategory: v.eventCategory as EventCategory,
          startDate: v.startDate,
          endDate: v.endDate,
          startTime: timeOrNull(v.startTime),
          price: numberOrNull(v.price),
        };
    }
  }

  private fill(type: ListingType, listing: AnyListing): void {
    this.slots.clear();
    const patch: Record<string, unknown> = {
      destinationId: listing.destination.id,
      name: listing.name,
      description: listing.description,
      address: listing.address ?? '',
      latitude: listing.latitude,
      longitude: listing.longitude,
      imageUrl: listing.imageUrl ?? '',
      status: listing.status,
    };
    if (type === 'ACCOMMODATION') {
      const a = listing as Accommodation;
      Object.assign(patch, {
        accommodationType: a.accommodationType,
        starRating: a.starRating,
        pricePerNight: a.pricePerNight,
        checkInTime: timeOrNull(a.checkInTime) ?? '',
        checkOutTime: timeOrNull(a.checkOutTime) ?? '',
      });
    } else if (type === 'RESTAURANT') {
      const r = listing as Restaurant;
      Object.assign(patch, { cuisine: r.cuisine ?? '', priceRange: r.priceRange ?? '', averagePrice: r.averagePrice });
      (r.openingHours ?? []).forEach((slot) => this.addSlot(slot));
    } else if (type === 'ACTIVITY') {
      const a = listing as Activity;
      Object.assign(patch, { activityCategory: a.activityCategory, durationMinutes: a.durationMinutes, price: a.price });
    } else {
      const e = listing as TravelEvent;
      Object.assign(patch, {
        eventCategory: e.eventCategory,
        startDate: e.startDate,
        endDate: e.endDate,
        startTime: timeOrNull(e.startTime) ?? '',
        price: e.price,
      });
    }
    this.form.patchValue(patch);
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.loadedName.set(listing.name);
    this.title.setTitle(`Modifier « ${listing.name} » · Administration`);
    if ((this.location.getState() as { created?: boolean } | null)?.created && this.loadState() === 'loading') {
      this.notice.set({ kind: 'success', message: 'Le service a été créé. Vous pouvez maintenant lui ajouter des médias.' });
    }
  }
}
