import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { combineLatest, switchMap } from 'rxjs';

import { User } from '../../../core/api/auth';
import { PageResponse } from '../../../core/api/page';
import { AuthService } from '../../../core/auth/auth.service';
import { LOADING, LoadState, toLoadState } from '../../../core/http/load-state';
import { Pagination } from '../../../shared/components/pagination/pagination';
import { AdminUserService } from '../data-access/admin-user.service';
import { pageIndex } from '../shared/admin-form';
import { formatInstant } from '../shared/admin-format';

const PAGE_SIZE = 20;

/** `/admin/users`: every account, sorted by e-mail. */
@Component({
  selector: 'mt-user-admin-list',
  imports: [RouterLink, Pagination],
  templateUrl: './user-admin-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class UserAdminList {
  readonly page = input<string>();

  private readonly users = inject(AdminUserService);
  private readonly reload = signal(0);
  private readonly auth = inject(AuthService);
  protected readonly currentUserId = computed(() => this.auth.user()?.id ?? null);
  private readonly pageIdx = computed(() => pageIndex(this.page()));

  protected readonly state = toSignal(
    combineLatest([toObservable(this.pageIdx), toObservable(this.reload)]).pipe(
      switchMap(([page]) => toLoadState(this.users.list({ page, size: PAGE_SIZE, sort: 'email,asc' }))),
    ),
    { initialValue: LOADING as LoadState<PageResponse<User>> },
  );

  protected readonly date = formatInstant;

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
