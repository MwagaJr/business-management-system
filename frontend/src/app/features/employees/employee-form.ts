import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { API } from '@core/http/api';
import { Department, Employee, Paginated } from '@core/models/api';
import { AppSettingsService } from '@core/services/app-settings.service';
import { OptionsService } from '@core/services/options.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { ErrorState } from '@shared/components/states';
import { applyServerErrors, cleanPayload, fieldError, fromIsoDate, toIsoDate } from '@shared/utils/forms';
import { resourceApi } from '@shared/utils/resource-api';

/** Create (/employees/new) and edit (/employees/:id/edit) share this page. */
@Component({
  selector: 'app-employee-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatButtonModule,
    MatIconModule,
    PageHeader,
    ErrorState,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page narrow">
      <app-page-header
        [title]="isEdit() ? 'Edit employee' : 'New employee'"
        [subtitle]="isEdit() ? existing()?.full_name : 'Add someone to the team. An employee number is assigned automatically.'"
        [crumbs]="crumbs()"
      />

      @if (existingResource.error()) {
        <div class="card"><app-error-state [error]="existingResource.error()" (retry)="existingResource.reload()" /></div>
      } @else {
        @if (formError()) {
          <div class="banner" role="alert"><mat-icon svgIcon="error" />{{ formError() }}</div>
        }
        <form class="card card-pad" [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div class="form-grid">
            <div class="form-section-title">Personal details</div>
            <mat-form-field>
              <mat-label>First name</mat-label>
              <input matInput formControlName="first_name" />
              <mat-error>{{ err('first_name', 'First name') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Last name</mat-label>
              <input matInput formControlName="last_name" />
              <mat-error>{{ err('last_name', 'Last name') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Email</mat-label>
              <input matInput type="email" formControlName="email" />
              <mat-error>{{ err('email', 'Email') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Phone</mat-label>
              <input matInput formControlName="phone" />
              <mat-error>{{ err('phone', 'Phone') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Date of birth</mat-label>
              <input matInput [matDatepicker]="dob" formControlName="date_of_birth" [max]="maxBirthDate" />
              <mat-datepicker-toggle matIconSuffix [for]="dob" />
              <mat-datepicker #dob startView="multi-year" />
              <mat-error>{{ err('date_of_birth', 'Date of birth') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Gender</mat-label>
              <mat-select formControlName="gender">
                <mat-option [value]="null">Not specified</mat-option>
                @for (o of options()?.genders; track o.value) {
                  <mat-option [value]="o.value">{{ o.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field class="full">
              <mat-label>Address</mat-label>
              <textarea matInput rows="2" formControlName="address"></textarea>
              <mat-error>{{ err('address', 'Address') }}</mat-error>
            </mat-form-field>

            <div class="form-section-title">Employment</div>
            <mat-form-field>
              <mat-label>Department</mat-label>
              <mat-select formControlName="department_id">
                @for (d of departments(); track d.id) {
                  <mat-option [value]="d.id">{{ d.name }}</mat-option>
                }
              </mat-select>
              <mat-error>{{ err('department_id', 'Department') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Job title</mat-label>
              <input matInput formControlName="job_title" />
              <mat-error>{{ err('job_title', 'Job title') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Employment type</mat-label>
              <mat-select formControlName="employment_type">
                @for (o of options()?.employment_types; track o.value) {
                  <mat-option [value]="o.value">{{ o.label }}</mat-option>
                }
              </mat-select>
              <mat-error>{{ err('employment_type', 'Employment type') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Status</mat-label>
              <mat-select formControlName="status">
                @for (o of options()?.employment_statuses; track o.value) {
                  <mat-option [value]="o.value">{{ o.label }}</mat-option>
                }
              </mat-select>
              <mat-error>{{ err('status', 'Status') }}</mat-error>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Hire date</mat-label>
              <input matInput [matDatepicker]="hired" formControlName="hire_date" />
              <mat-datepicker-toggle matIconSuffix [for]="hired" />
              <mat-datepicker #hired />
              <mat-error>{{ err('hire_date', 'Hire date') }}</mat-error>
            </mat-form-field>
            @if (isTerminated()) {
              <mat-form-field>
                <mat-label>Termination date</mat-label>
                <input matInput [matDatepicker]="ended" formControlName="termination_date" [min]="form.controls.hire_date.value" />
                <mat-datepicker-toggle matIconSuffix [for]="ended" />
                <mat-datepicker #ended />
                <mat-error>{{ err('termination_date', 'Termination date') }}</mat-error>
              </mat-form-field>
            } @else {
              <div></div>
            }
            <mat-form-field>
              <mat-label>Annual salary</mat-label>
              <input matInput type="number" min="0" step="0.01" formControlName="salary" />
              <span matTextPrefix>{{ currencySymbol() }}&nbsp;</span>
              <mat-error>{{ err('salary', 'Salary') }}</mat-error>
            </mat-form-field>

            <div class="form-section-title">Emergency contact & notes</div>
            <mat-form-field>
              <mat-label>Contact name</mat-label>
              <input matInput formControlName="emergency_contact_name" />
            </mat-form-field>
            <mat-form-field>
              <mat-label>Contact phone</mat-label>
              <input matInput formControlName="emergency_contact_phone" />
            </mat-form-field>
            <mat-form-field class="full">
              <mat-label>Notes</mat-label>
              <textarea matInput rows="3" formControlName="notes"></textarea>
              <mat-error>{{ err('notes', 'Notes') }}</mat-error>
            </mat-form-field>
          </div>

          <div class="form-actions">
            <a mat-button [routerLink]="cancelLink()">Cancel</a>
            <button mat-flat-button type="submit" [disabled]="saving() || (isEdit() && !existing())">
              {{ saving() ? 'Saving…' : isEdit() ? 'Save changes' : 'Create employee' }}
            </button>
          </div>
        </form>
      }
    </div>
  `,
  styles: `
    .narrow { max-width: 960px; }
    .banner { display: flex; gap: 10px; padding: 10px 12px; border-radius: 8px; background: var(--mb-expense-soft); color: var(--mb-expense); }
    .banner mat-icon { width: 20px; height: 20px; flex: none; }
  `,
})
export class EmployeeForm {
  /** Route parameter; absent on /employees/new. */
  readonly id = input<string>();

  private readonly api = resourceApi<Employee>('employees');
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly currencySymbol = inject(AppSettingsService).currencySymbol;
  protected readonly options = inject(OptionsService).options;

  protected readonly isEdit = computed(() => !!this.id());
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly maxBirthDate = new Date(new Date().getFullYear() - 16, 11, 31);

  protected readonly existingResource = httpResource<Employee>(() => (this.id() ? this.api.itemUrl(this.id()!) : undefined));
  protected readonly existing = computed(() => (this.existingResource.hasValue() ? this.existingResource.value() : undefined));
  private readonly departmentList = httpResource<Paginated<Department>>(() => ({ url: `${API}/departments`, params: { per_page: 100 } }));
  protected readonly departments = computed(() => (this.departmentList.hasValue() ? this.departmentList.value().data : []));

  protected readonly form = inject(FormBuilder).group({
    first_name: ['', [Validators.required, Validators.maxLength(60)]],
    last_name: ['', [Validators.required, Validators.maxLength(60)]],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    date_of_birth: [null as Date | null],
    gender: [null as string | null],
    address: [''],
    department_id: [null as number | null, Validators.required],
    job_title: ['', [Validators.required, Validators.maxLength(100)]],
    employment_type: ['full_time', Validators.required],
    status: ['active', Validators.required],
    hire_date: [new Date() as Date | null, Validators.required],
    termination_date: [null as Date | null],
    salary: [null as number | null, [Validators.required, Validators.min(0)]],
    emergency_contact_name: [''],
    emergency_contact_phone: [''],
    notes: [''],
  });

  protected readonly isTerminated = toSignal(
    this.form.controls.status.valueChanges.pipe(map((status) => status === 'terminated')),
    { initialValue: false },
  );

  protected readonly crumbs = computed(() =>
    this.isEdit()
      ? [{ label: 'Employees', link: '/employees' }, { label: this.existing()?.full_name ?? '…', link: ['/employees', this.id()] }, { label: 'Edit' }]
      : [{ label: 'Employees', link: '/employees' }, { label: 'New' }],
  );
  protected readonly cancelLink = computed(() => (this.isEdit() ? ['/employees', this.id()] : ['/employees']));

  constructor() {
    // Fill the form once the employee being edited has loaded.
    effect(() => {
      const e = this.existing();
      if (!e) return;
      this.form.reset({
        ...e,
        date_of_birth: fromIsoDate(e.date_of_birth),
        hire_date: fromIsoDate(e.hire_date),
        termination_date: fromIsoDate(e.termination_date),
        salary: Number(e.salary),
        phone: e.phone ?? '',
        address: e.address ?? '',
        emergency_contact_name: e.emergency_contact_name ?? '',
        emergency_contact_phone: e.emergency_contact_phone ?? '',
        notes: e.notes ?? '',
      });
    });
  }

  protected err(name: keyof typeof this.form.controls, label: string): string {
    return fieldError(this.form.controls[name], label);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const payload = cleanPayload({
      ...v,
      date_of_birth: toIsoDate(v.date_of_birth),
      hire_date: toIsoDate(v.hire_date),
      termination_date: v.status === 'terminated' ? toIsoDate(v.termination_date) : null,
    });

    this.saving.set(true);
    this.formError.set(null);
    const request = this.isEdit() ? this.api.update(this.id()!, payload) : this.api.create(payload);
    request.subscribe({
      next: (employee) => {
        this.toast.success(this.isEdit() ? 'Changes saved.' : `${employee.full_name} was added (${employee.employee_number}).`);
        void this.router.navigate(['/employees', employee.id]);
      },
      error: (e) => {
        this.saving.set(false);
        const unmatched = applyServerErrors(this.form, e);
        if (unmatched.length) this.formError.set(unmatched[0]);
      },
    });
  }
}
