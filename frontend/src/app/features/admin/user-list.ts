import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { AuthService } from '@core/auth/auth.service';
import { API } from '@core/http/api';
import { Paginated, User } from '@core/models/api';
import { ConfirmService } from '@core/services/confirm.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { SearchInput } from '@shared/components/search-input';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { CanDirective } from '@shared/directives/can.directive';
import { InitialsPipe, RelativeTimePipe } from '@shared/pipes/format.pipes';
import { injectListQuery, latestValue } from '@shared/utils/list-query';
import { UserDialog } from './user-dialog';

const ROLE_FILTERS = ['Super Admin', 'Administrator', 'Finance Manager', 'HR Manager', 'Sales Manager', 'Inventory Manager', 'Viewer'];

// icons: filter_alt_off more_vert person_add block check_circle
@Component({
  selector: 'app-user-list',
  imports: [
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    PageHeader,
    SearchInput,
    EmptyState,
    ErrorState,
    TableSkeleton,
    StatusChip,
    CanDirective,
    InitialsPipe,
    RelativeTimePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Users" subtitle="People who can sign in, and the roles that decide what they can do.">
        <button mat-flat-button *appCan="'users.create'" (click)="edit(null)"><mat-icon svgIcon="person_add" /> Invite user</button>
      </app-page-header>

      <div class="card table-card">
        <div class="list-toolbar">
          <app-search-input placeholder="Search name or email…" [value]="q.search()" (search)="q.setSearch($event)" />
          <mat-select class="filter-select" placeholder="Any role" [value]="q.filters().role" (selectionChange)="q.setFilter('role', $event.value)">
            <mat-option value="">Any role</mat-option>
            @for (r of roleFilters; track r) {
              <mat-option [value]="r">{{ r }}</mat-option>
            }
          </mat-select>
          <mat-select class="filter-select narrow" placeholder="Any status" [value]="q.filters().is_active" (selectionChange)="q.setFilter('is_active', $event.value)">
            <mat-option value="">Any status</mat-option>
            <mat-option value="1">Active</mat-option>
            <mat-option value="0">Deactivated</mat-option>
          </mat-select>
          @if (q.activeFilterCount() || q.search()) {
            <button mat-button (click)="q.reset()"><mat-icon svgIcon="filter_alt_off" /> Clear</button>
          }
        </div>

        @if (list.error()) {
          <app-error-state [error]="list.error()" (retry)="list.reload()" />
        } @else if (!page()) {
          <app-table-skeleton />
        } @else if (page()!.data.length === 0) {
          <app-empty-state icon="group" title="No users found" />
        } @else {
          <div class="table-scroll" [class.reloading]="list.isLoading()">
            <table mat-table [dataSource]="page()!.data" matSort [matSortActive]="q.sortActive()" [matSortDirection]="q.sortDirection()"
              (matSortChange)="q.setSort($event)" matSortDisableClear>
              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>User</th>
                <td mat-cell *matCellDef="let u">
                  <div class="person">
                    <span class="avatar">{{ u.name | initials }}</span>
                    <div class="stack-tight">
                      <span class="cell-primary">{{ u.name }} @if (u.id === me()?.id) { <span class="you">You</span> }</span>
                      <span class="cell-secondary">{{ u.email }}</span>
                    </div>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="roles">
                <th mat-header-cell *matHeaderCellDef>Roles</th>
                <td mat-cell *matCellDef="let u">
                  <div class="roles">
                    @for (r of u.roles; track r) {
                      <span class="role" [class.super]="r === 'Super Admin'">{{ r }}</span>
                    }
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef>Status</th>
                <td mat-cell *matCellDef="let u"><app-status-chip [value]="u.is_active ? 'active' : 'inactive'" [label]="u.is_active ? 'Active' : 'Deactivated'" /></td>
              </ng-container>
              <ng-container matColumnDef="last_login_at">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Last sign-in</th>
                <td mat-cell *matCellDef="let u" class="muted">{{ u.last_login_at ? (u.last_login_at | relativeTime) : 'Never' }}</td>
              </ng-container>
              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef></th>
                <td mat-cell *matCellDef="let u" class="actions">
                  @if (u.id !== me()?.id && (canUpdate || canDelete)) {
                    <button mat-icon-button [matMenuTriggerFor]="menu" aria-label="User actions"><mat-icon svgIcon="more_vert" /></button>
                    <mat-menu #menu="matMenu" xPosition="before">
                      @if (canUpdate) {
                        <button mat-menu-item (click)="edit(u)"><mat-icon svgIcon="edit" />Edit</button>
                        <button mat-menu-item (click)="toggleActive(u)">
                          <mat-icon [svgIcon]="u.is_active ? 'block' : 'check_circle'" />{{ u.is_active ? 'Deactivate' : 'Reactivate' }}
                        </button>
                      }
                      @if (canDelete) {
                        <button mat-menu-item (click)="remove(u)"><mat-icon svgIcon="delete" />Delete</button>
                      }
                    </mat-menu>
                  } @else if (u.id === me()?.id && canUpdate) {
                    <button mat-icon-button (click)="edit(u)" aria-label="Edit"><mat-icon svgIcon="edit" /></button>
                  }
                </td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="columns"></tr>
              <tr mat-row *matRowDef="let u; columns: columns" [class.deactivated]="!u.is_active"></tr>
            </table>
          </div>
          <mat-paginator [length]="page()!.meta.total" [pageIndex]="q.page() - 1" [pageSize]="q.perPage()"
            [pageSizeOptions]="[10, 25, 50]" (page)="q.setPage($event)" showFirstLastButtons />
        }
      </div>
    </div>
  `,
  styles: `
    .roles { display: flex; flex-wrap: wrap; gap: 4px; }
    .role { font-size: 12px; padding: 2px 8px; border-radius: 6px; background: var(--mb-neutral-soft); color: var(--mb-text-2); white-space: nowrap; }
    .role.super { background: var(--mb-brand-soft); color: var(--mb-brand); font-weight: 600; }
    .you { font-size: 11px; font-weight: 600; margin-left: 6px; padding: 1px 6px; border-radius: 6px; background: var(--mb-info-soft); color: var(--mb-info); }
    .actions { width: 56px; text-align: right; }
    tr.deactivated td { opacity: 0.65; }
  `,
})
export class UserList {
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  protected readonly me = this.auth.user;
  protected readonly canUpdate = this.auth.can('users.update');
  protected readonly canDelete = this.auth.can('users.delete');
  protected readonly roleFilters = ROLE_FILTERS;
  protected readonly q = injectListQuery({ sort: 'name', filters: ['role', 'is_active'] as const });
  protected readonly columns = ['name', 'roles', 'status', 'last_login_at', 'actions'];

  protected readonly list = httpResource<Paginated<User>>(() => ({ url: `${API}/users`, params: this.q.params() }));
  protected readonly page = latestValue(this.list);

  protected edit(user: User | null): void {
    this.dialog
      .open(UserDialog, { data: user, width: '640px' })
      .afterClosed()
      .subscribe((saved?: User) => {
        if (!saved) return;
        this.toast.success(user ? 'User updated.' : `${saved.name} can now sign in.`);
        this.list.reload();
      });
  }

  protected toggleActive(user: User): void {
    const activating = !user.is_active;
    this.confirm
      .ask({
        title: activating ? `Reactivate ${user.name}?` : `Deactivate ${user.name}?`,
        message: activating
          ? 'They will be able to sign in again with their existing password.'
          : 'They are signed out everywhere immediately and cannot sign in until reactivated. Their records are kept.',
        confirmText: activating ? 'Reactivate' : 'Deactivate',
        destructive: !activating,
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.http.patch<User>(`${API}/users/${user.id}/status`, { is_active: activating }).subscribe(() => {
          this.toast.success(activating ? `${user.name} was reactivated.` : `${user.name} was deactivated.`);
          this.list.reload();
        });
      });
  }

  protected remove(user: User): void {
    this.confirm
      .ask({
        title: `Delete ${user.name}?`,
        message: 'This permanently removes the account. Users who recorded transactions or stock movements cannot be deleted; deactivate them instead.',
        confirmText: 'Delete user',
        destructive: true,
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.http.delete(`${API}/users/${user.id}`).subscribe(() => {
          this.toast.success(`${user.name} was deleted.`);
          this.list.reload();
        });
      });
  }
}
