import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { API, toApiError } from '@core/http/api';
import { DataList, PermissionGroup, Role } from '@core/models/api';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { ErrorState, TableSkeleton } from '@shared/components/states';
import { fieldError } from '@shared/utils/forms';
import { resourceApi } from '@shared/utils/resource-api';

/** Permission matrix editor for a new or existing role (/admin/roles/new, /admin/roles/:id). */
@Component({
  selector: 'app-role-editor',
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatCheckboxModule, MatButtonModule, MatIconModule, PageHeader, ErrorState, TableSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page narrow">
      <app-page-header [title]="isEdit() ? 'Edit role' : 'New role'"
        subtitle="Tick what members of this role may do. Changes apply on their next request."
        [crumbs]="[{ label: 'Roles & permissions', link: '/admin/roles' }, { label: isEdit() ? (role()?.name ?? '…') : 'New' }]" />

      @if (catalog.error() || roleResource.error()) {
        <div class="card"><app-error-state [error]="catalog.error() || roleResource.error()" (retry)="catalog.reload(); roleResource.reload()" /></div>
      } @else if (!groups() || (isEdit() && !role())) {
        <div class="card"><app-table-skeleton [rows]="10" /></div>
      } @else {
        @if (error()) {
          <div class="banner" role="alert"><mat-icon svgIcon="error" />{{ error() }}</div>
        }
        <div class="card card-pad">
          <mat-form-field class="name">
            <mat-label>Role name</mat-label>
            <input matInput [formControl]="name" />
            @if (role()?.is_system) {
              <mat-hint>Built-in roles keep their name.</mat-hint>
            }
            <mat-error>{{ nameError() }}</mat-error>
          </mat-form-field>
        </div>

        <div class="card matrix">
          <div class="matrix-head">
            <strong>{{ selected().size }}</strong>&nbsp;of {{ total() }} permissions selected
            <span class="spacer"></span>
            <button mat-button type="button" (click)="setAll(true)">Select all</button>
            <button mat-button type="button" (click)="setAll(false)">Clear</button>
          </div>
          @for (g of groups(); track g.module) {
            <section class="module">
              <mat-checkbox class="module-toggle" [checked]="countIn(g) === g.permissions.length"
                [indeterminate]="countIn(g) > 0 && countIn(g) < g.permissions.length" (change)="setModule(g, $event.checked)">
                <strong>{{ g.module }}</strong>
              </mat-checkbox>
              <div class="perms">
                @for (p of g.permissions; track p.name) {
                  <mat-checkbox [checked]="selected().has(p.name)" (change)="setPermission(p.name, $event.checked)">
                    {{ p.label }} <code>{{ p.name }}</code>
                  </mat-checkbox>
                }
              </div>
            </section>
          }
        </div>

        <div class="form-actions">
          <a mat-button routerLink="/admin/roles">Cancel</a>
          <button mat-flat-button (click)="save()" [disabled]="saving()">{{ saving() ? 'Saving…' : isEdit() ? 'Save role' : 'Create role' }}</button>
        </div>
      }
    </div>
  `,
  styles: `
    .narrow { max-width: 980px; }
    .name { max-width: 420px; }
    .matrix-head { display: flex; align-items: center; padding: 10px 16px 10px 20px; border-bottom: 1px solid var(--mb-border); color: var(--mb-text-2); }
    .module { display: grid; grid-template-columns: 200px minmax(0, 1fr); gap: 12px; padding: 12px 20px; border-bottom: 1px solid var(--mb-border); }
    .module:last-child { border-bottom: 0; }
    @media (max-width: 700px) { .module { grid-template-columns: minmax(0, 1fr); } }
    .perms { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 0 12px; }
    code { font-size: 11px; color: var(--mb-text-3); margin-left: 4px; }
    .banner { display: flex; gap: 10px; padding: 10px 12px; border-radius: 8px; background: var(--mb-expense-soft); color: var(--mb-expense); }
    .banner mat-icon { width: 20px; height: 20px; flex: none; }
  `,
})
export class RoleEditor {
  readonly id = input<string>();

  private readonly api = resourceApi<Role>('roles');
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);

  protected readonly isEdit = computed(() => !!this.id());
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly name = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(60)] });
  protected readonly selected = signal(new Set<string>());

  protected readonly catalog = httpResource<DataList<PermissionGroup>>(() => `${API}/permissions`);
  protected readonly groups = computed(() => (this.catalog.hasValue() ? this.catalog.value().data : undefined));
  protected readonly total = computed(() => (this.groups() ?? []).reduce((n, g) => n + g.permissions.length, 0));

  protected readonly roleResource = httpResource<Role>(() => (this.id() ? this.api.itemUrl(this.id()!) : undefined));
  protected readonly role = computed(() => (this.roleResource.hasValue() ? this.roleResource.value() : undefined));

  constructor() {
    effect(() => {
      const role = this.role();
      if (!role) return;
      this.name.setValue(role.name);
      if (role.is_system) this.name.disable();
      this.selected.set(new Set(role.permissions));
    });
  }

  protected nameError(): string {
    return fieldError(this.name, 'Name');
  }

  protected countIn(group: PermissionGroup): number {
    const selected = this.selected();
    return group.permissions.filter((p) => selected.has(p.name)).length;
  }

  protected setPermission(name: string, on: boolean): void {
    this.selected.update((set) => {
      const next = new Set(set);
      if (on) next.add(name);
      else next.delete(name);
      return next;
    });
  }

  protected setModule(group: PermissionGroup, on: boolean): void {
    this.selected.update((set) => {
      const next = new Set(set);
      group.permissions.forEach((p) => (on ? next.add(p.name) : next.delete(p.name)));
      return next;
    });
  }

  protected setAll(on: boolean): void {
    this.selected.set(on ? new Set((this.groups() ?? []).flatMap((g) => g.permissions.map((p) => p.name))) : new Set());
  }

  protected save(): void {
    if (this.name.invalid) {
      this.name.markAsTouched();
      return;
    }
    const payload = { name: this.name.getRawValue().trim(), permissions: [...this.selected()] };
    this.saving.set(true);
    this.error.set(null);
    (this.isEdit() ? this.api.update(this.id()!, payload) : this.api.create(payload)).subscribe({
      next: (role) => {
        this.toast.success(this.isEdit() ? `${role.name} saved.` : `${role.name} was created.`);
        // The current user's own permissions may have changed.
        if (this.auth.user()?.roles.includes(role.name)) this.auth.refresh().subscribe();
        void this.router.navigate(['/admin/roles']);
      },
      error: (e) => {
        this.saving.set(false);
        const err = toApiError(e);
        if (err.errors?.['name']) {
          this.name.setErrors({ server: err.errors['name'][0] });
          this.name.markAsTouched();
        } else {
          this.error.set(err.errors ? Object.values(err.errors)[0][0] : err.message);
        }
      },
    });
  }
}
