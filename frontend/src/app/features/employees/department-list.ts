import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { API } from '@core/http/api';
import { Department, Employee, Paginated } from '@core/models/api';
import { ConfirmService } from '@core/services/confirm.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { EmptyState, ErrorState } from '@shared/components/states';
import { CanDirective } from '@shared/directives/can.directive';
import { InitialsPipe } from '@shared/pipes/format.pipes';
import { applyServerErrors, cleanPayload, fieldError } from '@shared/utils/forms';
import { resourceApi } from '@shared/utils/resource-api';

@Component({
  selector: 'app-department-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data ? 'Edit department' : 'New department' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <div class="form-grid">
          <mat-form-field>
            <mat-label>Code</mat-label>
            <input matInput formControlName="code" maxlength="10" placeholder="e.g. FIN" />
            <mat-error>{{ err('code', 'Code') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Name</mat-label>
            <input matInput formControlName="name" />
            <mat-error>{{ err('name', 'Name') }}</mat-error>
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>Manager</mat-label>
            <mat-select formControlName="manager_id">
              <mat-option [value]="null">No manager</mat-option>
              @for (e of managers(); track e.id) {
                <mat-option [value]="e.id">{{ e.full_name }} · {{ e.job_title }}</mat-option>
              }
            </mat-select>
            <mat-hint>Terminated employees cannot manage a department.</mat-hint>
            <mat-error>{{ err('manager_id', 'Manager') }}</mat-error>
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>Description</mat-label>
            <textarea matInput rows="3" formControlName="description"></textarea>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save' }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class DepartmentDialog {
  protected readonly data = inject<Department | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<DepartmentDialog>);
  private readonly api = resourceApi<Department>('departments');
  protected readonly saving = signal(false);

  private readonly employees = httpResource<Paginated<Employee>>(() => ({
    url: `${API}/employees`,
    params: { per_page: 100, sort: 'last_name' },
  }));
  protected readonly managers = computed(() =>
    (this.employees.hasValue() ? this.employees.value().data : []).filter((e) => e.status !== 'terminated'),
  );

  protected readonly form = inject(FormBuilder).group({
    code: [this.data?.code ?? '', [Validators.required, Validators.maxLength(10)]],
    name: [this.data?.name ?? '', [Validators.required, Validators.maxLength(100)]],
    manager_id: [this.data?.manager_id ?? (null as number | null)],
    description: [this.data?.description ?? ''],
  });

  protected err(name: keyof typeof this.form.controls, label: string): string {
    return fieldError(this.form.controls[name], label);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const payload = cleanPayload({ ...this.form.getRawValue(), code: this.form.getRawValue().code?.toUpperCase() });
    (this.data ? this.api.update(this.data.id, payload) : this.api.create(payload)).subscribe({
      next: (department) => this.ref.close(department),
      error: (e) => {
        this.saving.set(false);
        applyServerErrors(this.form, e);
      },
    });
  }
}

@Component({
  selector: 'app-department-list',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatMenuModule, PageHeader, EmptyState, ErrorState, CanDirective, InitialsPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Departments" subtitle="How the organisation is structured, and who leads each team."
        [crumbs]="[{ label: 'Employees', link: '/employees' }, { label: 'Departments' }]">
        <button mat-flat-button *appCan="'departments.manage'" (click)="edit(null)"><mat-icon svgIcon="add" /> New department</button>
      </app-page-header>

      @if (list.error()) {
        <div class="card"><app-error-state [error]="list.error()" (retry)="list.reload()" /></div>
      } @else if (!departments()) {
        <div class="grid grid-3">
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <div class="card dept"><span class="skeleton" style="height: 18px; width: 50%"></span><span class="skeleton" style="height: 40px"></span></div>
          }
        </div>
      } @else if (departments()!.length === 0) {
        <div class="card"><app-empty-state icon="account_tree" title="No departments yet" message="Create departments to organise employees." /></div>
      } @else {
        <div class="grid grid-3">
          @for (d of departments(); track d.id) {
            <article class="card dept">
              <header>
                <span class="code">{{ d.code }}</span>
                <h3>{{ d.name }}</h3>
                <span class="spacer"></span>
                <ng-container *appCan="'departments.manage'">
                  <button mat-icon-button [matMenuTriggerFor]="menu" aria-label="Department actions"><mat-icon svgIcon="more_vert" /></button>
                  <mat-menu #menu="matMenu" xPosition="before">
                    <button mat-menu-item (click)="edit(d)"><mat-icon svgIcon="edit" />Edit</button>
                    <button mat-menu-item (click)="remove(d)"><mat-icon svgIcon="delete" />Delete</button>
                  </mat-menu>
                </ng-container>
              </header>
              <p class="desc">{{ d.description || 'No description.' }}</p>
              <footer>
                @if (d.manager) {
                  <div class="person">
                    <span class="avatar">{{ d.manager.name | initials }}</span>
                    <div class="stack-tight">
                      <span class="cell-primary">{{ d.manager.name }}</span>
                      <span class="cell-secondary">{{ d.manager.job_title }}</span>
                    </div>
                  </div>
                } @else {
                  <span class="subtle small">No manager assigned</span>
                }
                <a class="count" [routerLink]="['/employees']" [queryParams]="{ department_id: d.id }">
                  <strong>{{ d.employees_count ?? 0 }}</strong> employees
                </a>
              </footer>
            </article>
          }
        </div>
      }
    </div>
  `,
  styles: `
    // icons: more_vert
    .dept { display: flex; flex-direction: column; gap: 12px; padding: 18px 18px 16px 20px; }
    header { display: flex; align-items: center; gap: 10px; }
    h3 { font-size: 15px; }
    .code { font-family: ui-monospace, monospace; font-size: 11.5px; font-weight: 600; padding: 2px 7px; border-radius: 6px;
      background: var(--mb-brand-soft); color: var(--mb-brand); }
    .desc { margin: 0; color: var(--mb-text-2); font-size: 13px; min-height: 40px; }
    footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 12px; border-top: 1px solid var(--mb-border); }
    .person { min-width: 0; }
    .count { color: var(--mb-text-2); font-size: 13px; white-space: nowrap; }
    .count strong { color: var(--mb-text); }
  `,
})
export class DepartmentList {
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly api = resourceApi<Department>('departments');

  protected readonly list = httpResource<Paginated<Department>>(() => ({ url: this.api.url, params: { per_page: 100 } }));
  protected readonly departments = computed(() => (this.list.hasValue() ? this.list.value().data : undefined));

  protected edit(department: Department | null): void {
    this.dialog
      .open(DepartmentDialog, { data: department, width: '560px' })
      .afterClosed()
      .subscribe((saved?: Department) => {
        if (!saved) return;
        this.toast.success(department ? 'Department updated.' : `${saved.name} was created.`);
        this.list.reload();
      });
  }

  protected remove(department: Department): void {
    this.confirm
      .ask({
        title: `Delete ${department.name}?`,
        message: 'Departments that still have employees (including archived ones) cannot be deleted.',
        confirmText: 'Delete',
        destructive: true,
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.remove(department.id).subscribe(() => {
          this.toast.success(`${department.name} was deleted.`);
          this.list.reload();
        });
      });
  }
}
