import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';

import { DestinationRequest, MediaTarget } from '../../../core/api/admin';
import { Destination } from '../../../core/api/destination';
import { DESTINATION_CATEGORY_LABELS, DestinationCategory } from '../../../core/api/destination-category';
import { errorMessage } from '../../../core/http/api-error';
import { AdminDestinationService } from '../data-access/admin-destination.service';
import { MediaManager } from '../media/media-manager';
import { AdminAlert, Notice } from '../shared/admin-alert';
import {
  applyFieldErrors,
  FIELD_CLASS,
  fieldError,
  focusFirstInvalid,
  numberOrNull,
  parseId,
  requiredText,
  textOrNull,
  urlValidators,
} from '../shared/admin-form';

/** `/admin/destinations/new` and `/admin/destinations/:id/edit` (with the media of the destination). */
@Component({
  selector: 'mt-destination-admin-form',
  imports: [ReactiveFormsModule, RouterLink, MediaManager, AdminAlert],
  templateUrl: './destination-admin-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class DestinationAdminForm {
  /** Route param of the edit page; absent on the creation page. */
  readonly id = input<string>();

  private readonly destinations = inject(AdminDestinationService);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  private readonly location = inject(Location);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly editing = computed(() => this.id() !== undefined);
  protected readonly destinationId = computed(() => parseId(this.id()));
  protected readonly mediaTarget = computed<MediaTarget | null>(() => {
    const id = this.destinationId();
    return this.editing() && id !== null && this.loadState() === 'ready' ? { kind: 'destination', id } : null;
  });
  protected readonly loadState = signal<'loading' | 'ready' | 'not-found' | 'error'>('ready');
  protected readonly loadError = signal('');
  protected readonly loadedName = signal('');

  protected readonly fieldClass = FIELD_CLASS;
  protected readonly categoryLabels = DESTINATION_CATEGORY_LABELS;
  protected readonly categories = Object.keys(DESTINATION_CATEGORY_LABELS) as DestinationCategory[];

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [...requiredText, Validators.maxLength(150)]],
    description: ['', [...requiredText, Validators.maxLength(5000)]],
    city: ['', [...requiredText, Validators.maxLength(100)]],
    region: ['', [...requiredText, Validators.maxLength(100)]],
    category: ['' as DestinationCategory | '', Validators.required],
    imageUrl: ['', urlValidators],
    latitude: [null as number | null, [Validators.min(-90), Validators.max(90)]],
    longitude: [null as number | null, [Validators.min(-180), Validators.max(180)]],
  });
  protected readonly submitting = signal(false);
  protected readonly notice = signal<Notice | null>(null);
  protected readonly error = fieldError;

  constructor() {
    effect(() => {
      if (this.editing()) {
        this.load();
      }
    });
  }

  protected load(): void {
    const id = this.destinationId();
    if (id === null) {
      this.loadState.set('not-found');
      return;
    }
    this.loadState.set('loading');
    this.destinations.get(id).subscribe({
      next: (d) => {
        this.fill(d);
        if ((this.location.getState() as { created?: boolean } | null)?.created) {
          this.notice.set({ kind: 'success', message: 'La destination a été créée. Vous pouvez maintenant lui ajouter des médias.' });
        }
        this.loadState.set('ready');
      },
      error: (error: unknown) => {
        this.loadError.set(errorMessage(error));
        this.loadState.set(error instanceof HttpErrorResponse && error.status === 404 ? 'not-found' : 'error');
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
    const request: DestinationRequest = {
      name: v.name.trim(),
      description: v.description.trim(),
      city: v.city.trim(),
      region: v.region.trim(),
      category: v.category as DestinationCategory,
      imageUrl: textOrNull(v.imageUrl),
      latitude: numberOrNull(v.latitude),
      longitude: numberOrNull(v.longitude),
    };
    const id = this.destinationId();
    const editing = this.editing() && id !== null;
    const call = editing ? this.destinations.update(id, request) : this.destinations.create(request);
    this.submitting.set(true);
    this.notice.set(null);
    call.subscribe({
      next: (saved) => {
        this.submitting.set(false);
        if (editing) {
          this.fill(saved);
          this.notice.set({ kind: 'success', message: 'Les modifications ont été enregistrées.' });
        } else {
          // The edit page then offers the media of the new destination.
          void this.router.navigate(['/admin/destinations', saved.id, 'edit'], { state: { created: true } });
        }
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        const unmatched = applyFieldErrors(this.form, error);
        if (unmatched === null || unmatched.length > 0) {
          // 409 name already taken…
          this.notice.set({ kind: 'error', message: unmatched?.join(' ') || errorMessage(error) });
        } else {
          setTimeout(() => focusFirstInvalid(this.host.nativeElement));
        }
      },
    });
  }

  private fill(d: Destination): void {
    this.form.reset({
      name: d.name,
      description: d.description,
      city: d.city,
      region: d.region,
      category: d.category,
      imageUrl: d.imageUrl ?? '',
      latitude: d.latitude,
      longitude: d.longitude,
    });
    this.loadedName.set(d.name);
    this.title.setTitle(`Modifier « ${d.name} » · Administration`);
  }
}
