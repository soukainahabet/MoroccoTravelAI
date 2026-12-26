import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';

import { RoleName, User } from '../../../core/api/auth';
import { AuthService } from '../../../core/auth/auth.service';
import { errorMessage } from '../../../core/http/api-error';
import { AdminUserService } from '../data-access/admin-user.service';
import { AdminAlert, Notice } from '../shared/admin-alert';
import { parseId } from '../shared/admin-form';
import { formatDate, formatInstant } from '../shared/admin-format';
import { ConfirmDialog } from '../shared/confirm-dialog';

export const ROLE_LABELS: Readonly<Record<RoleName, string>> = {
  USER: 'Utilisateur',
  ADMIN: 'Administrateur',
};

/** `/admin/users/:id`: an account, its roles and its activation. */
@Component({
  selector: 'mt-user-admin-detail',
  imports: [RouterLink, ConfirmDialog, AdminAlert],
  templateUrl: './user-admin-detail.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class UserAdminDetail {
  readonly id = input<string>();

  private readonly users = inject(AdminUserService);
  private readonly auth = inject(AuthService);
  private readonly title = inject(Title);

  protected readonly userId = computed(() => parseId(this.id()));
  protected readonly loadState = signal<'loading' | 'ready' | 'not-found' | 'error'>('loading');
  protected readonly loadError = signal('');
  protected readonly user = signal<User | null>(null);
  protected readonly self = computed(() => this.user() !== null && this.user()!.id === this.auth.user()?.id);

  protected readonly roleNames: RoleName[] = ['USER', 'ADMIN'];
  protected readonly roleLabels = ROLE_LABELS;
  /** Roles ticked in the form. */
  protected readonly roles = signal<RoleName[]>([]);
  protected readonly rolesChanged = computed(() => {
    const current = this.user()?.roles ?? [];
    const chosen = this.roles();
    return current.length !== chosen.length || chosen.some((r) => !current.includes(r));
  });
  protected readonly savingRoles = signal(false);
  protected readonly notice = signal<Notice | null>(null);

  protected readonly confirmingDisable = signal(false);
  protected readonly savingStatus = signal(false);
  protected readonly statusError = signal<string | null>(null);

  protected readonly date = formatDate;
  protected readonly dateTime = formatInstant;

  constructor() {
    effect(() => {
      this.userId();
      this.load();
    });
  }

  protected load(): void {
    const id = this.userId();
    if (id === null) {
      this.loadState.set('not-found');
      return;
    }
    this.loadState.set('loading');
    this.users.get(id).subscribe({
      next: (user) => {
        this.show(user);
        this.loadState.set('ready');
      },
      error: (error: unknown) => {
        this.loadError.set(errorMessage(error));
        this.loadState.set(error instanceof HttpErrorResponse && error.status === 404 ? 'not-found' : 'error');
      },
    });
  }

  protected toggleRole(role: RoleName, checked: boolean): void {
    this.roles.update((roles) => (checked ? [...new Set([...roles, role])] : roles.filter((r) => r !== role)));
  }

  protected saveRoles(): void {
    const user = this.user();
    if (!user || this.roles().length === 0) return;
    this.savingRoles.set(true);
    this.notice.set(null);
    // Stable order, as displayed.
    const roles = this.roleNames.filter((r) => this.roles().includes(r));
    this.users.updateRoles(user.id, roles).subscribe({
      next: (updated) => {
        this.savingRoles.set(false);
        this.show(updated);
        this.notice.set({ kind: 'success', message: 'Les rôles ont été mis à jour.' });
      },
      error: (error: unknown) => {
        this.savingRoles.set(false);
        // 422: an administrator cannot remove its own ADMIN role.
        this.notice.set({ kind: 'error', message: errorMessage(error) });
      },
    });
  }

  protected resetRoles(): void {
    this.roles.set([...(this.user()?.roles ?? [])]);
  }

  /** Disabling asks for a confirmation; enabling is immediate. */
  protected changeStatus(): void {
    const user = this.user();
    if (!user) return;
    if (user.enabled) {
      this.statusError.set(null);
      this.confirmingDisable.set(true);
    } else {
      this.applyStatus(true);
    }
  }

  protected applyStatus(enabled: boolean): void {
    const user = this.user();
    if (!user) return;
    this.savingStatus.set(true);
    this.statusError.set(null);
    this.notice.set(null);
    this.users.updateStatus(user.id, enabled).subscribe({
      next: (updated) => {
        this.savingStatus.set(false);
        this.confirmingDisable.set(false);
        this.show(updated);
        this.notice.set({ kind: 'success', message: enabled ? 'Le compte a été réactivé.' : 'Le compte a été désactivé.' });
      },
      error: (error: unknown) => {
        this.savingStatus.set(false);
        // 422: an administrator cannot disable its own account.
        if (this.confirmingDisable()) {
          this.statusError.set(errorMessage(error));
        } else {
          this.notice.set({ kind: 'error', message: errorMessage(error) });
        }
      },
    });
  }

  private show(user: User): void {
    this.user.set(user);
    this.roles.set([...user.roles]);
    this.title.setTitle(`${user.firstName} ${user.lastName} · Administration`);
  }
}
