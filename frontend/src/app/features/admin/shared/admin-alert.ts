import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Result of an action, shown above a list or a form: success (polite status) or failure (alert). */
export interface Notice {
  kind: 'success' | 'error';
  message: string;
}

@Component({
  selector: 'mt-admin-alert',
  template: `
    @if (notice(); as n) {
      <div
        [attr.role]="n.kind === 'error' ? 'alert' : 'status'"
        class="flex items-start justify-between gap-4 rounded-control border px-4 py-3 text-sm font-medium"
        [class]="n.kind === 'error' ? 'border-terracotta-200 bg-terracotta-50 text-terracotta-900' : 'border-cedar-200 bg-cedar-50 text-cedar-800'"
      >
        <p>{{ n.message }}</p>
        <button type="button" class="-my-1 shrink-0 rounded-control px-2 py-1 hover:bg-white/60" (click)="dismissed.emit()">
          <span aria-hidden="true">×</span><span class="sr-only">Fermer le message</span>
        </button>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAlert {
  readonly notice = input<Notice | null>(null);
  readonly dismissed = output<void>();
}
