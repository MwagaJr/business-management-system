import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { Employee } from '@core/models/api';
import { ConfirmService } from '@core/services/confirm.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { EmptyState, ErrorState } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { CanDirective } from '@shared/directives/can.directive';
import { AppDatePipe, InitialsPipe, LabelPipe, MoneyPipe } from '@shared/pipes/format.pipes';
import { resourceApi } from '@shared/utils/resource-api';

@Component({
  selector: 'app-employee-detail',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    PageHeader,
    EmptyState,
    ErrorState,
    StatusChip,
    CanDirective,
    AppDatePipe,
    MoneyPipe,
    LabelPipe,
    InitialsPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      @if (resource.error(); as error) {
        @if (notFound()) {
          <div class="card">
            <app-empty-state icon="person_off" title="Employee not found" message="This employee may have been deleted.">
              <a mat-flat-button routerLink="/employees">Back to employees</a>
            </app-empty-state>
          </div>
        } @else {
          <div class="card"><app-error-state [error]="error" (retry)="resource.reload()" /></div>
        }
      } @else if (employee(); as e) {
        <app-page-header [title]="e.full_name" [crumbs]="[{ label: 'Employees', link: '/employees' }, { label: e.employee_number }]">
          <a mat-stroked-button *appCan="'employees.update'" [routerLink]="['/employees', e.id, 'edit']"><mat-icon svgIcon="edit" /> Edit</a>
          <button mat-stroked-button class="danger" *appCan="'employees.delete'" (click)="remove(e)"><mat-icon svgIcon="delete" /> Delete</button>
        </app-page-header>

        <div class="card hero">
          <span class="avatar lg">{{ e.full_name | initials }}</span>
          <div class="hero-main">
            <div class="row"><h2>{{ e.job_title }}</h2><app-status-chip [value]="e.status" [label]="e.status | label: 'employment_statuses'" /></div>
            <div class="muted">{{ e.department?.name }} · {{ e.employment_type | label: 'employment_types' }} · since {{ e.hire_date | appDate }}</div>
          </div>
          <div class="hero-figure">
            <span class="subtle small">Annual salary</span>
            <strong class="tabular">{{ e.salary | money }}</strong>
            <span class="subtle small tabular">{{ e.monthly_salary | money }} / month</span>
          </div>
        </div>

        <div class="grid grid-2">
          <section class="card">
            <div class="card-header"><h3>Employment</h3></div>
            <dl class="facts">
              <div><dt>Employee number</dt><dd class="mono">{{ e.employee_number }}</dd></div>
              <div><dt>Department</dt><dd>{{ e.department?.name }}</dd></div>
              <div><dt>Job title</dt><dd>{{ e.job_title }}</dd></div>
              <div><dt>Employment type</dt><dd>{{ e.employment_type | label: 'employment_types' }}</dd></div>
              <div><dt>Hire date</dt><dd>{{ e.hire_date | appDate }}</dd></div>
              @if (e.termination_date) {
                <div><dt>Termination date</dt><dd>{{ e.termination_date | appDate }}</dd></div>
              }
              @if (e.managed_departments?.length) {
                <div><dt>Manages</dt><dd>{{ managed() }}</dd></div>
              }
              <div>
                <dt>System account</dt>
                <dd>
                  @if (e.user) {
                    {{ e.user.email }} <app-status-chip [value]="e.user.is_active ? 'active' : 'inactive'" />
                  } @else {
                    <span class="subtle">No login</span>
                  }
                </dd>
              </div>
            </dl>
          </section>

          <section class="card">
            <div class="card-header"><h3>Contact</h3></div>
            <dl class="facts">
              <div><dt>Email</dt><dd><a [href]="'mailto:' + e.email">{{ e.email }}</a></dd></div>
              <div><dt>Phone</dt><dd>{{ e.phone || '—' }}</dd></div>
              <div class="wide"><dt>Address</dt><dd>{{ e.address || '—' }}</dd></div>
              <div><dt>Date of birth</dt><dd>{{ e.date_of_birth | appDate }}</dd></div>
              <div><dt>Gender</dt><dd>{{ e.gender | label: 'genders' }}</dd></div>
              <div><dt>Emergency contact</dt><dd>{{ e.emergency_contact_name || '—' }}</dd></div>
              <div><dt>Emergency phone</dt><dd>{{ e.emergency_contact_phone || '—' }}</dd></div>
            </dl>
          </section>
        </div>

        @if (e.notes) {
          <section class="card">
            <div class="card-header"><h3>Notes</h3></div>
            <p class="notes">{{ e.notes }}</p>
          </section>
        }

        <p class="subtle small">Created {{ e.created_at | appDate: true }} · Last updated {{ e.updated_at | appDate: true }}</p>
      } @else {
        <div class="card hero"><span class="skeleton" style="height: 56px; width: 100%"></span></div>
        <div class="grid grid-2"><div class="card" style="height: 280px"></div><div class="card" style="height: 280px"></div></div>
      }
    </div>
  `,
  styles: `
    // icons: person_off
    .hero { display: flex; align-items: center; gap: 18px; padding: 20px 24px; flex-wrap: wrap; }
    .hero-main { flex: 1; min-width: 220px; }
    .hero-main h2 { font-size: 17px; }
    .hero-figure { display: flex; flex-direction: column; align-items: flex-end; }
    .hero-figure strong { font-size: 22px; letter-spacing: -0.02em; }
    .wide { grid-column: 1 / -1; }
    .notes { margin: 0; padding: 16px 20px; white-space: pre-line; color: var(--mb-text-2); }
    .danger { color: var(--mb-expense); }
  `,
})
export class EmployeeDetail {
  readonly id = input.required<string>();

  private readonly api = resourceApi<Employee>('employees');
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly resource = httpResource<Employee>(() => this.api.itemUrl(this.id()));
  protected readonly employee = computed(() => (this.resource.hasValue() ? this.resource.value() : undefined));
  protected readonly notFound = computed(() => (this.resource.error() as { status?: number } | undefined)?.status === 404);
  protected readonly managed = computed(() => (this.employee()?.managed_departments ?? []).map((d) => d.name).join(', '));

  protected remove(employee: Employee): void {
    this.confirm
      .ask({
        title: `Delete ${employee.full_name}?`,
        message: 'The record is archived and disappears from lists and reports. Use the Terminated status instead if they left the company.',
        confirmText: 'Delete employee',
        destructive: true,
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.remove(employee.id).subscribe(() => {
          this.toast.success(`${employee.full_name} was deleted.`);
          void this.router.navigate(['/employees']);
        });
      });
  }
}
