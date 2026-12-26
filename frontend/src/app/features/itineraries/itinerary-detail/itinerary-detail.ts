import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import { Itinerary, ItineraryItem, ItineraryItemRequest } from '../../../core/api/itinerary';
import { errorMessage } from '../../../core/http/api-error';
import { formatDay } from '../../catalog/shared/catalog-format';
import { formatDuration } from '../../destinations/destination-detail/detail-format';
import { controlError } from '../../auth/ui/form-errors';
import { ItineraryService } from '../data-access/itinerary.service';
import { itineraryDays, itineraryPeriod, parseId } from '../itinerary-format';
import { stepOf, tripOf, visibleDescription, visibleNotes } from '../../planner/planner-meta';
import { PickedTarget, TargetPicker } from '../target-picker/target-picker';
import { PhotoCreditLine } from '../../destinations/photo-credit/photo-credit';
import { CARD_IMAGE_WIDTH } from '../../../shared/images/image-url';
import { RetryImage } from '../../../shared/images/retry-image';
import { PhotoDisplay } from '../../destinations/photo-credit/photo-display';

type PageState =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'ready'; itinerary: Itinerary };

/** Step being added (with its chosen target) or edited. */
type StepEditor = { mode: 'add'; target: PickedTarget | null } | { mode: 'edit'; item: ItineraryItem };

/**
 * `/itineraries/:id`: an itinerary and its ordered steps. Steps are added from the real catalog, edited (date,
 * duration, notes), removed and moved up or down; the itinerary itself can be edited or deleted.
 */
@Component({
  selector: 'mt-itinerary-detail',
  imports: [ReactiveFormsModule, RouterLink, TargetPicker, PhotoCreditLine, RetryImage],
  templateUrl: './itinerary-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class ItineraryDetail {
  readonly id = input.required<string>();

  private readonly itineraries = inject(ItineraryService);
  private readonly router = inject(Router);
  private readonly title = inject(Title);

  protected readonly itineraryId = computed(() => parseId(this.id()));
  protected readonly state = signal<PageState>({ status: 'loading' });
  /** A change in progress (add, edit, move, remove, delete): actions are disabled meanwhile. */
  protected readonly busy = signal(false);
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly editor = signal<StepEditor | null>(null);
  protected readonly confirmDelete = signal(false);

  protected readonly stepForm = inject(NonNullableFormBuilder).group({
    visitDate: [''],
    durationMinutes: [null as number | null, [Validators.min(1), Validators.max(1440)]],
    notes: ['', [Validators.maxLength(1000)]],
  });

  protected readonly period = itineraryPeriod;
  protected readonly days = itineraryDays;
  protected readonly day = formatDay;
  protected readonly duration = formatDuration;
  protected readonly error = controlError;
  protected readonly description = visibleDescription;
  protected readonly notesOf = visibleNotes;
  /** Step thumbnails (500 px, new attempts; hidden rather than replaced when given up); credit only once displayed. */
  protected readonly photo = new PhotoDisplay(CARD_IMAGE_WIDTH);
  protected readonly isPlannerTrip = (itinerary: Itinerary) => tripOf(itinerary).meta !== null;

  constructor() {
    effect(() => {
      this.itineraryId();
      this.load();
    });
  }

  protected load(): void {
    const id = this.itineraryId();
    if (id === null) {
      this.showNotFound();
      return;
    }
    this.state.set({ status: 'loading' });
    this.itineraries.get(id).subscribe({
      next: (itinerary) => this.show(itinerary),
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && (error.status === 404 || error.status === 403)) {
          this.showNotFound();
        } else {
          this.state.set({ status: 'error', message: errorMessage(error) });
        }
      },
    });
  }

  protected targetLink(item: ItineraryItem): (string | number)[] | null {
    const target = item.target;
    switch (target.type) {
      case 'DESTINATION':
        return ['/destinations', target.id];
      case 'ACCOMMODATION':
        return ['/catalog/accommodations', target.id];
      case 'RESTAURANT':
        return ['/catalog/restaurants', target.id];
      case 'ACTIVITY':
        return ['/catalog/activities', target.id];
      case 'EVENT':
        return ['/catalog/events', target.id];
    }
  }

  // ---------- Steps ----------

  protected startAdd(): void {
    this.actionError.set(null);
    this.stepForm.reset({ visitDate: '', durationMinutes: null, notes: '' });
    this.editor.set({ mode: 'add', target: null });
  }

  protected pick(target: PickedTarget): void {
    this.editor.set({ mode: 'add', target });
  }

  protected startEdit(item: ItineraryItem): void {
    this.actionError.set(null);
    this.stepForm.reset({ visitDate: item.visitDate ?? '', durationMinutes: item.durationMinutes, notes: visibleNotes(item.notes) });
    this.editor.set({ mode: 'edit', item });
  }

  protected cancelEditor(): void {
    this.editor.set(null);
  }

  protected saveStep(itinerary: Itinerary): void {
    const editor = this.editor();
    if (!editor || this.stepForm.invalid) {
      this.stepForm.markAllAsTouched();
      return;
    }
    const { visitDate, durationMinutes, notes } = this.stepForm.getRawValue();
    const details: Pick<ItineraryItemRequest, 'visitDate' | 'startTime' | 'durationMinutes' | 'mealType' | 'notes'> = {
      visitDate: visitDate || null,
      durationMinutes: durationMinutes || null,
      notes: notes.trim() || null,
    };
    let call: Observable<Itinerary>;
    if (editor.mode === 'add') {
      if (!editor.target) return;
      const isDestination = editor.target.kind === 'destination';
      const request: ItineraryItemRequest = {
        destinationId: isDestination ? editor.target.id : null,
        listingId: isDestination ? null : editor.target.id,
        ...details,
      };
      call = this.itineraries.addItem(itinerary.id, request);
    } else {
      // A step of the travel planner keeps its time and meal (a PUT clears the absent fields).
      const { meta } = stepOf(editor.item);
      const target = editor.item.target;
      const request: ItineraryItemRequest = {
        destinationId: target.type === 'DESTINATION' ? target.id : null,
        listingId: target.type === 'DESTINATION' ? null : target.id,
        ...details,
        startTime: meta.time,
        mealType: meta.meal,
      };
      call = this.itineraries.updateItem(itinerary.id, editor.item.id, request);
    }
    this.run(call, editor.mode === 'add' ? 'Étape ajoutée.' : 'Étape modifiée.', () => this.editor.set(null));
  }

  protected remove(itinerary: Itinerary, item: ItineraryItem): void {
    this.run(this.itineraries.removeItem(itinerary.id, item.id), `« ${item.target.name} » a été retiré de l’itinéraire.`);
  }

  protected move(itinerary: Itinerary, index: number, offset: -1 | 1): void {
    const ids = itinerary.items.map((item) => item.id);
    const target = index + offset;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    const name = itinerary.items[index].target.name;
    this.run(this.itineraries.reorder(itinerary.id, ids), `« ${name} » est maintenant l’étape ${target + 1}.`);
  }

  // ---------- Itinerary ----------

  protected deleteItinerary(itinerary: Itinerary): void {
    this.busy.set(true);
    this.actionError.set(null);
    this.itineraries.delete(itinerary.id).subscribe({
      next: () => void this.router.navigate(['/itineraries']),
      error: (error: unknown) => {
        this.busy.set(false);
        this.confirmDelete.set(false);
        this.actionError.set(errorMessage(error));
      },
    });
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
        // Visit date outside the itinerary, unavailable listing, maximum of steps reached…
        this.actionError.set(errorMessage(error));
      },
    });
  }

  private show(itinerary: Itinerary): void {
    const items = [...itinerary.items].sort((a, b) => a.position - b.position);
    this.state.set({ status: 'ready', itinerary: { ...itinerary, items } });
    this.title.setTitle(`${itinerary.title} · MoroccoTravelAI`);
  }

  private showNotFound(): void {
    this.state.set({ status: 'not-found' });
    this.title.setTitle('Itinéraire introuvable · MoroccoTravelAI');
  }
}
