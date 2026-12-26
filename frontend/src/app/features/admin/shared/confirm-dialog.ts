import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';

let nextId = 0;

/**
 * Modal confirmation of a destructive action. Rendered by the parent with `@if` while an action is pending;
 * the parent keeps it open while the request runs (`busy`) and shows the server refusal in it (`error`).
 * Escape or the backdrop cancel; the focus starts on "Annuler" (the safe choice) and stays in the dialog.
 */
@Component({
  selector: 'mt-confirm-dialog',
  template: `
    <div class="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 sm:items-center" (click)="onBackdrop($event)">
      <div
        #panel
        role="alertdialog"
        aria-modal="true"
        [attr.aria-labelledby]="id + '-title'"
        [attr.aria-describedby]="id + '-message'"
        class="w-full max-w-md rounded-card bg-white p-6 shadow-elevated"
        (keydown)="onKeydown($event)"
      >
        <h2 [id]="id + '-title'" class="text-xl font-semibold">{{ title() }}</h2>
        <p [id]="id + '-message'" class="mt-2 text-ink-muted">{{ message() }}</p>
        @if (error(); as e) {
          <p role="alert" class="mt-4 rounded-control border border-terracotta-200 bg-terracotta-50 px-4 py-3 text-sm font-medium text-terracotta-900">{{ e }}</p>
        }
        <div class="mt-6 flex flex-wrap justify-end gap-3">
          <button #cancelButton type="button" class="btn btn-ghost border border-sand-300" [disabled]="busy()" (click)="cancelled.emit()">Annuler</button>
          <button type="button" class="btn bg-terracotta-700 text-white hover:bg-terracotta-800 disabled:opacity-60" [disabled]="busy()" (click)="confirmed.emit()">
            {{ busy() ? 'Patientez…' : confirmLabel() }}
          </button>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirmer');
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  protected readonly id = `mt-confirm-${nextId++}`;
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly cancelButton = viewChild.required<ElementRef<HTMLButtonElement>>('cancelButton');

  constructor() {
    afterNextRender(() => this.cancelButton().nativeElement.focus());
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget && !this.busy()) {
      this.cancelled.emit();
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && !this.busy()) {
      event.preventDefault();
      this.cancelled.emit();
      return;
    }
    if (event.key === 'Tab') {
      // Keep the focus inside the dialog.
      const buttons = [...this.panel().nativeElement.querySelectorAll<HTMLButtonElement>('button:not([disabled])')];
      if (buttons.length === 0) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }
}
