import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { API } from '@core/http/api';
import { DataList, PermissionGroup, Role } from '@core/models/api';
import { ConfirmService } from '@core/services/confirm.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { EmptyState, ErrorState } from '@shared/components/states';
import { resourceApi } from '@shared/utils/resource-api';

// icons: lock shield
@Component({
  selector: 'app-role-list',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatTooltipModule, PageHeader, EmptyState, ErrorState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Roles & permissions" subtitle="A role is a named set of permissions. Users can hold several roles.">
        <a mat-flat-button routerLink="/admin/roles/new"><mat-icon svgIcon="add" /> New role</a>
      </app-page-header>

      @if (roles.error()) {
        <div class="card"><app-error-state [error]="roles.error()" (retry)="roles.reload()" /></div>
      } @else if (!rows()) {
        <div class="grid grid-3">
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <div class="card role"><span class="skeleton" style="height: 18px; width: 50%"></span><span class="skeleton" style="height: 60px"></span></div>
          }
        </div>
      } @else if (rows()!.length === 0) {
        <div class="card"><app-empty-state icon="admin_panel_settings" title="No roles" /></div>
      } @else {
        <div class="grid grid-3">
          @for (r of rows(); track r.id) {
            <article class="card role">
              <header>
                <span class="badge" [class.system]="r.is_system"><mat-icon [svgIcon]="r.is_locked ? 'lock' : 'shield'" /></span>
                <div class="stack-tight">
                  <h3>{{ r.name }}</h3>
                  <span class="cell-secondary">{{ r.is_system ? 'Built-in role' : 'Custom role' }} · {{ r.users_count }} user{{ r.users_count === 1 ? '' : 's' }}</span>
                </div>
              </header>

              <div class="coverage">
                @for (m of coverage(r); track m.module) {
                  <span class="module" [class.full]="m.granted === m.total" [class.none]="m.granted === 0"
                    [matTooltip]="m.module + ': ' + m.granted + ' of ' + m.total">{{ m.module }}</span>
                }
              </div>

              <footer>
                <span class="subtle small">{{ r.is_locked ? 'All permissions' : r.permissions.length + ' permissions' }}</span>
                <span class="spacer"></span>
                @if (!r.is_locked) {
                  <a mat-button [routerLink]="['/admin/roles', r.id]">Edit</a>
                }
                @if (!r.is_system) {
                  <button mat-button class="danger" (click)="remove(r)" [disabled]="r.users_count > 0"
                    [matTooltip]="r.users_count > 0 ? 'Remove it from all users first' : ''">Delete</button>
                }
              </footer>
            </article>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .role { display: flex; flex-direction: column; gap: 14px; padding: 18px 18px 12px 20px; }
    header { display: flex; gap: 12px; align-items: center; }
    h3 { font-size: 15px; }
    .badge { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px; flex: none;
      background: var(--mb-neutral-soft); color: var(--mb-text-2); }
    .badge.system { background: var(--mb-brand-soft); color: var(--mb-brand); }
    .badge mat-icon { width: 20px; height: 20px; }
    .coverage { display: flex; flex-wrap: wrap; gap: 5px; }
    .module { font-size: 11.5px; padding: 2px 8px; border-radius: 6px; background: var(--mb-info-soft); color: var(--mb-info); }
    .module.full { background: var(--mb-income-soft); color: var(--mb-income); }
    .module.none { background: transparent; color: var(--mb-text-3); text-decoration: line-through; border: 1px dashed var(--mb-border); }
    footer { display: flex; align-items: center; gap: 4px; padding-top: 8px; border-top: 1px solid var(--mb-border); }
    .danger { color: var(--mb-expense); }
  `,
})
export class RoleList {
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly api = resourceApi<Role>('roles');

  protected readonly roles = httpResource<DataList<Role>>(() => this.api.url);
  protected readonly rows = computed(() => (this.roles.hasValue() ? this.roles.value().data : undefined));
  private readonly catalog = httpResource<DataList<PermissionGroup>>(() => `${API}/permissions`);

  /** Per-module summary: how many of the module's permissions the role holds. */
  protected coverage(role: Role): { module: string; granted: number; total: number }[] {
    const groups = this.catalog.hasValue() ? this.catalog.value().data : [];
    const granted = new Set(role.permissions);
    return groups.map((g) => ({
      module: g.module,
      total: g.permissions.length,
      granted: role.is_locked ? g.permissions.length : g.permissions.filter((p) => granted.has(p.name)).length,
    }));
  }

  protected remove(role: Role): void {
    this.confirm
      .ask({ title: `Delete the ${role.name} role?`, message: 'No users hold this role. This cannot be undone.', confirmText: 'Delete role', destructive: true })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.remove(role.id).subscribe(() => {
          this.toast.success(`${role.name} was deleted.`);
          this.roles.reload();
        });
      });
  }
}
