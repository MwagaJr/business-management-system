import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { AuthService } from '@core/auth/auth.service';
import { API, cleanParams } from '@core/http/api';
import { PeriodPreset, Report, ReportFormat, ReportType } from '@core/models/api';
import { AppSettingsService } from '@core/services/app-settings.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { AppDatePipe, formatMoney } from '@shared/pipes/format.pipes';
import { toIsoDate } from '@shared/utils/forms';

interface ReportDef {
  type: ReportType;
  title: string;
  description: string;
  icon: string;
  permission: string;
  periodic: boolean;
}

const REPORTS: ReportDef[] = [
  { type: 'financial', title: 'Financial', description: 'Income, expenses, margin and category breakdown.', icon: 'account_balance', permission: 'transactions.view', periodic: true },
  { type: 'employees', title: 'Workforce', description: 'Headcount, departments, payroll and hires.', icon: 'badge', permission: 'employees.view', periodic: true },
  { type: 'customers', title: 'Customers', description: 'Revenue by customer, new customers and status.', icon: 'storefront', permission: 'customers.view', periodic: true },
  { type: 'inventory', title: 'Inventory', description: 'Stock valuation, movements and reorder list.', icon: 'inventory_2', permission: 'products.view', periodic: true },
];

const PERIODS: { value: PeriodPreset; label: string }[] = [
  { value: 'month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'quarter', label: 'This quarter' },
  { value: 'year', label: 'This year' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'custom', label: 'Custom range' },
];

// icons: account_balance picture_as_pdf table_view download
@Component({
  selector: 'app-reports',
  imports: [
    MatButtonModule,
    MatSelectModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressSpinnerModule,
    PageHeader,
    EmptyState,
    ErrorState,
    TableSkeleton,
    AppDatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Reports" subtitle="Preview a report, then export it as PDF or Excel for sharing." />

      @if (available().length === 0) {
        <div class="card"><app-empty-state icon="lock" title="No reports available" message="Your role does not include any report data." /></div>
      } @else {
        <div class="types" role="tablist" aria-label="Report type">
          @for (r of available(); track r.type) {
            <button role="tab" class="type card" [class.selected]="type() === r.type" [attr.aria-selected]="type() === r.type" (click)="type.set(r.type)">
              <span class="icon"><mat-icon [svgIcon]="r.icon" /></span>
              <span class="stack-tight">
                <strong>{{ r.title }}</strong>
                <span class="cell-secondary">{{ r.description }}</span>
              </span>
            </button>
          }
        </div>

        <div class="card controls">
          <mat-select class="filter-select" [value]="period()" (selectionChange)="period.set($event.value)" aria-label="Period">
            @for (p of periods; track p.value) {
              <mat-option [value]="p.value">{{ p.label }}</mat-option>
            }
          </mat-select>
          @if (period() === 'custom') {
            <mat-form-field class="range" subscriptSizing="dynamic">
              <mat-date-range-input [rangePicker]="picker">
                <input matStartDate placeholder="From" (dateChange)="from.set(iso($event.value))" />
                <input matEndDate placeholder="To" (dateChange)="to.set(iso($event.value))" />
              </mat-date-range-input>
              <mat-datepicker-toggle matIconSuffix [for]="picker" />
              <mat-date-range-picker #picker />
            </mat-form-field>
          }
          <span class="spacer"></span>
          @if (canExport) {
            <button mat-stroked-button (click)="download('pdf')" [disabled]="!!downloading() || !ready()">
              @if (downloading() === 'pdf') { <mat-spinner diameter="16" /> } @else { <mat-icon svgIcon="picture_as_pdf" /> }
              PDF
            </button>
            <button mat-stroked-button (click)="download('xlsx')" [disabled]="!!downloading() || !ready()">
              @if (downloading() === 'xlsx') { <mat-spinner diameter="16" /> } @else { <mat-icon svgIcon="table_view" /> }
              Excel
            </button>
          } @else {
            <span class="subtle small">Exporting needs the “Export reports” permission.</span>
          }
        </div>

        <article class="card report">
          @if (!ready()) {
            <app-empty-state icon="date_range" title="Choose a date range" message="Pick a start and end date to build the report." />
          } @else if (report.error()) {
            <app-error-state [error]="report.error()" (retry)="report.reload()" />
          } @else if (data(); as r) {
            <header class="report-head" [class.reloading]="report.isLoading()">
              <div>
                <span class="eyebrow">{{ r.meta.company }}</span>
                <h2>{{ r.title }}</h2>
                <p class="muted">{{ r.subtitle }}</p>
              </div>
              <div class="meta subtle small">
                Generated {{ r.meta.generated_at | appDate: true }}<br />by {{ r.meta.generated_by }}
              </div>
            </header>

            <div class="summary">
              @for (s of r.summary; track s.label) {
                <div class="kpi">
                  <span>{{ s.label }}</span>
                  <strong class="tabular">{{ format(s.value, s.format) }}</strong>
                </div>
              }
            </div>

            @for (section of r.sections; track section.title) {
              <section class="section">
                <h3>{{ section.title }}</h3>
                @if (section.rows.length) {
                  <div class="table-scroll">
                    <table class="report-table">
                      <thead>
                        <tr>
                          @for (c of section.columns; track c.key) {
                            <th [class.num]="isNumeric(c.format)">{{ c.label }}</th>
                          }
                        </tr>
                      </thead>
                      <tbody>
                        @for (row of section.rows; track $index) {
                          <tr>
                            @for (c of section.columns; track c.key) {
                              <td [class.num]="isNumeric(c.format)">{{ format(row[c.key], c.format) }}</td>
                            }
                          </tr>
                        }
                      </tbody>
                      @if (section.totals) {
                        <tfoot>
                          <tr>
                            @for (c of section.columns; track c.key) {
                              <td [class.num]="isNumeric(c.format)">{{ format(section.totals[c.key], c.format) }}</td>
                            }
                          </tr>
                        </tfoot>
                      }
                    </table>
                  </div>
                } @else {
                  <p class="subtle small">No data for this period.</p>
                }
              </section>
            }
          } @else {
            <app-table-skeleton [rows]="8" />
          }
        </article>
      }
    </div>
  `,
  styles: `
    // icons: date_range
    .types { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
    @media (max-width: 1000px) { .types { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .type { display: flex; gap: 12px; align-items: flex-start; padding: 16px; text-align: left; font: inherit; color: inherit; cursor: pointer; }
    .type:hover { border-color: var(--mb-border-strong); }
    .type.selected { border-color: var(--mb-brand); box-shadow: 0 0 0 3px var(--mb-brand-soft); }
    .type .icon { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px; flex: none; background: var(--mb-neutral-soft); color: var(--mb-text-2); }
    .type.selected .icon { background: var(--mb-brand-soft); color: var(--mb-brand); }
    .type strong { font-size: 14px; }
    .controls { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; padding: 12px 16px; }
    .controls mat-spinner { display: inline-block; margin-right: 6px; }
    .range { width: 250px; }

    .report { padding: 28px 32px; }
    @media (max-width: 700px) { .report { padding: 18px; } }
    .report-head { display: flex; justify-content: space-between; gap: 16px; padding-bottom: 18px; border-bottom: 2px solid var(--mb-text); }
    .eyebrow { font-size: 11.5px; font-weight: 650; text-transform: uppercase; letter-spacing: .08em; color: var(--mb-brand); }
    .report-head h2 { font-size: 24px; margin-top: 4px; }
    .report-head p { margin: 4px 0 0; }
    .meta { text-align: right; }
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 1px; margin: 20px 0 8px;
      background: var(--mb-border); border: 1px solid var(--mb-border); border-radius: 10px; overflow: hidden; }
    .kpi { display: flex; flex-direction: column; gap: 2px; padding: 12px 16px; background: var(--mb-surface-2); }
    .kpi span { font-size: 12px; color: var(--mb-text-3); }
    .kpi strong { font-size: 18px; }
    .section { margin-top: 26px; }
    .section h3 { font-size: 14px; margin-bottom: 10px; }
    .report-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .report-table th { text-align: left; font-size: 11.5px; text-transform: uppercase; letter-spacing: .04em; color: var(--mb-text-3);
      font-weight: 600; padding: 8px 10px; border-bottom: 1px solid var(--mb-border-strong); white-space: nowrap; }
    .report-table td { padding: 8px 10px; border-bottom: 1px solid var(--mb-border); }
    .report-table tfoot td { font-weight: 650; border-top: 1px solid var(--mb-border-strong); border-bottom: 0; }
    .report-table tbody tr:nth-child(even) td { background: var(--mb-surface-2); }
  `,
})
export class Reports {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly settings = inject(AppSettingsService);

  protected readonly periods = PERIODS;
  protected readonly canExport = this.auth.can('reports.export');
  protected readonly available = computed(() => REPORTS.filter((r) => this.auth.can(r.permission)));

  protected readonly type = signal<ReportType>(this.available()[0]?.type ?? 'financial');
  protected readonly period = signal<PeriodPreset>('month');
  protected readonly from = signal<string | null>(null);
  protected readonly to = signal<string | null>(null);
  protected readonly downloading = signal<'pdf' | 'xlsx' | null>(null);

  protected readonly ready = computed(() => this.period() !== 'custom' || (!!this.from() && !!this.to()));
  private readonly params = computed(() =>
    cleanParams({
      period: this.period(),
      from: this.period() === 'custom' ? this.from() : null,
      to: this.period() === 'custom' ? this.to() : null,
    }),
  );

  protected readonly report = httpResource<Report>(() =>
    this.available().length && this.ready() ? { url: `${API}/reports/${this.type()}`, params: this.params() } : undefined,
  );
  protected readonly data = computed(() => (this.report.hasValue() ? this.report.value() : undefined));

  protected iso(value: Date | null): string | null {
    return toIsoDate(value);
  }

  protected isNumeric(format: ReportFormat): boolean {
    return format === 'money' || format === 'number' || format === 'percent';
  }

  protected format(value: string | number | null | undefined, format: ReportFormat): string {
    if (value === null || value === undefined || value === '') return '—';
    switch (format) {
      case 'money':
        return formatMoney(value, this.settings.currency());
      case 'percent':
        return `${Number(value).toFixed(1)}%`;
      case 'number':
        return Number(value).toLocaleString('en-US');
      default:
        return String(value);
    }
  }

  /** Download the server-rendered file (the API sets the file name in Content-Disposition). */
  protected download(format: 'pdf' | 'xlsx'): void {
    this.downloading.set(format);
    this.http
      .get(`${API}/reports/${this.type()}`, { params: { ...this.params(), format }, responseType: 'blob', observe: 'response' })
      .subscribe({
        next: (response) => {
          const disposition = response.headers.get('Content-Disposition') ?? '';
          const name = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)?.[1] ?? `${this.type()}-report.${format}`;
          const url = URL.createObjectURL(response.body!);
          const link = Object.assign(document.createElement('a'), { href: url, download: decodeURIComponent(name) });
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          this.downloading.set(null);
          this.toast.success(`Downloaded ${decodeURIComponent(name)}.`);
        },
        error: () => this.downloading.set(null),
      });
  }
}
