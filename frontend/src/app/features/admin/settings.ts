import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { HttpClient } from '@angular/common/http';
import { formatDate } from '@angular/common';
import { API } from '@core/http/api';
import { DataList, Role, Settings } from '@core/models/api';
import { AppSettingsService } from '@core/services/app-settings.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { ErrorState, TableSkeleton } from '@shared/components/states';
import { applyServerErrors, cleanPayload, fieldError } from '@shared/utils/forms';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'KES', 'NGN', 'ZAR', 'INR', 'JPY', 'CHF', 'AED'];
const ADMIN_ROLES = ['Super Admin', 'Administrator'];

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatSlideToggleModule, MatButtonModule, MatIconModule, PageHeader, ErrorState, TableSkeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page narrow">
      <app-page-header title="Settings" subtitle="Company details and defaults used across the application, reports and exports." />

      @if (resource.error()) {
        <div class="card"><app-error-state [error]="resource.error()" (retry)="resource.reload()" /></div>
      } @else if (!resource.hasValue()) {
        <div class="card"><app-table-skeleton [rows]="8" /></div>
      } @else {
        <form [formGroup]="form" (ngSubmit)="save()" novalidate class="sections">
          <section class="card settings-section">
            <div class="intro">
              <h3>Company</h3>
              <p>Shown in the sidebar, on the sign-in page and at the top of every report.</p>
            </div>
            <div class="form-grid">
              <mat-form-field class="full">
                <mat-label>Company name</mat-label>
                <input matInput formControlName="company_name" />
                <mat-error>{{ err('company_name', 'Company name') }}</mat-error>
              </mat-form-field>
              <mat-form-field>
                <mat-label>Email</mat-label>
                <input matInput type="email" formControlName="company_email" />
                <mat-error>{{ err('company_email', 'Email') }}</mat-error>
              </mat-form-field>
              <mat-form-field>
                <mat-label>Phone</mat-label>
                <input matInput formControlName="company_phone" />
              </mat-form-field>
              <mat-form-field class="full">
                <mat-label>Address</mat-label>
                <textarea matInput rows="2" formControlName="company_address"></textarea>
              </mat-form-field>
              <mat-form-field class="full">
                <mat-label>Logo URL</mat-label>
                <input matInput formControlName="company_logo_url" placeholder="https://" />
                <mat-error>{{ err('company_logo_url', 'Logo URL') }}</mat-error>
              </mat-form-field>
            </div>
          </section>

          <section class="card settings-section">
            <div class="intro">
              <h3>Regional & finance</h3>
              <p>How amounts and dates are displayed, and when the financial year starts.</p>
            </div>
            <div class="form-grid">
              <mat-form-field>
                <mat-label>Currency</mat-label>
                <mat-select formControlName="currency">
                  @for (c of currencies(); track c) {
                    <mat-option [value]="c">{{ c }}</mat-option>
                  }
                </mat-select>
                <mat-error>{{ err('currency', 'Currency') }}</mat-error>
              </mat-form-field>
              <mat-form-field>
                <mat-label>Date format</mat-label>
                <mat-select formControlName="date_format">
                  @for (f of dateFormats(); track f) {
                    <mat-option [value]="f">{{ sample(f) }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field>
                <mat-label>Financial year starts in</mat-label>
                <mat-select formControlName="fiscal_year_start_month">
                  @for (m of months; track m; let i = $index) {
                    <mat-option [value]="i + 1">{{ m }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field>
                <mat-label>Default low-stock threshold</mat-label>
                <input matInput type="number" min="0" formControlName="low_stock_threshold" />
                <mat-hint>Suggested reorder level for new products.</mat-hint>
                <mat-error>{{ err('low_stock_threshold', 'Threshold') }}</mat-error>
              </mat-form-field>
            </div>
          </section>

          <section class="card settings-section">
            <div class="intro">
              <h3>Sign-up</h3>
              <p>Whether people can create their own account, and the role they start with.</p>
            </div>
            <div class="form-grid">
              <mat-slide-toggle class="full toggle" formControlName="allow_registration">Allow self-registration</mat-slide-toggle>
              <mat-form-field>
                <mat-label>Role for new sign-ups</mat-label>
                <mat-select formControlName="default_role">
                  @for (r of signupRoles(); track r) {
                    <mat-option [value]="r">{{ r }}</mat-option>
                  }
                </mat-select>
                <mat-hint>Administrative roles cannot be granted this way.</mat-hint>
                <mat-error>{{ err('default_role', 'Role') }}</mat-error>
              </mat-form-field>
            </div>
          </section>

          <div class="form-actions sticky">
            <button mat-button type="button" (click)="reset()" [disabled]="form.pristine || saving()">Discard changes</button>
            <button mat-flat-button type="submit" [disabled]="form.pristine || saving()">{{ saving() ? 'Saving…' : 'Save settings' }}</button>
          </div>
        </form>
      }
    </div>
  `,
  styles: `
    .narrow { max-width: 1000px; }
    .sections { display: flex; flex-direction: column; gap: 16px; }
    .settings-section { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 24px; padding: 22px 24px 10px; }
    @media (max-width: 800px) { .settings-section { grid-template-columns: minmax(0, 1fr); gap: 8px; } }
    .intro h3 { font-size: 15px; }
    .intro p { margin: 6px 0 0; font-size: 13px; color: var(--mb-text-2); }
    .toggle { margin: 6px 0 16px; }
    .sticky { position: sticky; bottom: 0; padding: 12px 0; background: linear-gradient(transparent, var(--mb-bg) 30%); }
  `,
})
export class SettingsPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly appSettings = inject(AppSettingsService);

  protected readonly months = MONTHS;
  protected readonly saving = signal(false);

  protected readonly resource = httpResource<{ data: Settings; options: { date_formats: string[] } }>(() => `${API}/settings`);
  private readonly roles = httpResource<DataList<Role>>(() => `${API}/roles`);

  protected readonly dateFormats = computed(() => (this.resource.hasValue() ? this.resource.value().options.date_formats : []));
  protected readonly currencies = computed(() => {
    const current = this.resource.hasValue() ? this.resource.value().data.currency : 'USD';
    return CURRENCIES.includes(current) ? CURRENCIES : [current, ...CURRENCIES];
  });
  protected readonly signupRoles = computed(() =>
    (this.roles.hasValue() ? this.roles.value().data.map((r) => r.name) : ['Viewer']).filter((r) => !ADMIN_ROLES.includes(r)),
  );

  protected readonly form = inject(FormBuilder).nonNullable.group({
    company_name: ['', [Validators.required, Validators.maxLength(120)]],
    company_email: ['', Validators.email],
    company_phone: [''],
    company_address: [''],
    company_logo_url: [''],
    currency: ['USD', Validators.required],
    date_format: ['MMM d, y', Validators.required],
    fiscal_year_start_month: [1, Validators.required],
    low_stock_threshold: [10, [Validators.required, Validators.min(0)]],
    allow_registration: [false],
    default_role: ['Viewer', Validators.required],
  });

  constructor() {
    effect(() => {
      if (this.resource.hasValue()) this.fill(this.resource.value().data);
    });
  }

  protected sample(format: string): string {
    return `${formatDate(new Date(), format, 'en-US')}  (${format})`;
  }

  protected err(name: keyof typeof this.form.controls, label: string): string {
    return fieldError(this.form.controls[name], label);
  }

  protected reset(): void {
    if (this.resource.hasValue()) this.fill(this.resource.value().data);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.http.put<{ data: Settings }>(`${API}/settings`, cleanPayload(this.form.getRawValue())).subscribe({
      next: ({ data }) => {
        this.saving.set(false);
        this.fill(data);
        this.appSettings.patch(data);
        this.toast.success('Settings saved.');
      },
      error: (e) => {
        this.saving.set(false);
        applyServerErrors(this.form, e);
      },
    });
  }

  private fill(data: Settings): void {
    this.form.reset({
      ...data,
      company_email: data.company_email ?? '',
      company_phone: data.company_phone ?? '',
      company_address: data.company_address ?? '',
      company_logo_url: data.company_logo_url ?? '',
    });
  }
}
