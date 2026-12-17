import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { API } from '@core/http/api';
import { Activity, Paginated } from '@core/models/api';
import { humanize } from '@core/services/options.service';
import { PageHeader } from '@shared/components/page-header';
import { SearchInput } from '@shared/components/search-input';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { AppDatePipe, RelativeTimePipe } from '@shared/pipes/format.pipes';
import { fromIsoDate, toIsoDate } from '@shared/utils/forms';
import { injectListQuery, latestValue } from '@shared/utils/list-query';

interface ChangeRow {
  field: string;
  old: string;
  new: string;
}

const MODULE_ICONS: Record<string, string> = {
  auth: 'login',
  user: 'person',
  role: 'admin_panel_settings',
  settings: 'settings',
  employee: 'badge',
  department: 'account_tree',
  customer: 'storefront',
  transaction: 'receipt_long',
  financial_category: 'sell',
  product: 'inventory_2',
  product_category: 'category',
  stock: 'swap_vert',
  report: 'summarize',
};

// icons: filter_alt_off login logout person keyboard_arrow_down keyboard_arrow_up arrow_right_alt history
@Component({
  selector: 'app-activity-log',
  imports: [
    MatPaginatorModule,
    MatSelectModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatButtonModule,
    MatIconModule,
    PageHeader,
    SearchInput,
    EmptyState,
    ErrorState,
    TableSkeleton,
    StatusChip,
    AppDatePipe,
    RelativeTimePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Activity log" subtitle="Who did what, and when. Every change to business data is recorded with before and after values." />

      <div class="card table-card">
        <div class="list-toolbar">
          <app-search-input placeholder="Search descriptions…" [value]="q.search()" (search)="q.setSearch($event)" />
          <mat-select class="filter-select" placeholder="All modules" [value]="q.filters().module" (selectionChange)="q.setFilter('module', $event.value)">
            <mat-option value="">All modules</mat-option>
            @for (m of facets()?.modules; track m) {
              <mat-option [value]="m">{{ humanize(m) }}</mat-option>
            }
          </mat-select>
          <mat-select class="filter-select narrow" placeholder="All events" [value]="q.filters().event" (selectionChange)="q.setFilter('event', $event.value)">
            <mat-option value="">All events</mat-option>
            @for (e of facets()?.events; track e) {
              <mat-option [value]="e">{{ humanize(e) }}</mat-option>
            }
          </mat-select>
          <mat-form-field class="range" subscriptSizing="dynamic">
            <mat-date-range-input [rangePicker]="range">
              <input matStartDate placeholder="From" [value]="from()" (dateChange)="q.setFilter('date_from', iso($event.value))" />
              <input matEndDate placeholder="To" [value]="to()" (dateChange)="q.setFilter('date_to', iso($event.value))" />
            </mat-date-range-input>
            <mat-datepicker-toggle matIconSuffix [for]="range" />
            <mat-date-range-picker #range />
          </mat-form-field>
          @if (q.activeFilterCount() || q.search()) {
            <button mat-button (click)="q.reset()"><mat-icon svgIcon="filter_alt_off" /> Clear</button>
          }
        </div>

        @if (list.error()) {
          <app-error-state [error]="list.error()" (retry)="list.reload()" />
        } @else if (!page()) {
          <app-table-skeleton />
        } @else if (page()!.data.length === 0) {
          <app-empty-state icon="history" title="No activity matches" />
        } @else {
          <ol class="feed" [class.reloading]="list.isLoading()">
            @for (a of page()!.data; track a.id) {
              <li [class.open]="expanded() === a.id">
                <button class="entry" type="button" (click)="toggle(a)" [attr.aria-expanded]="expanded() === a.id">
                  <span class="icon"><mat-icon [svgIcon]="icon(a.module, a.event)" /></span>
                  <span class="main">
                    <span class="desc">{{ a.description }}</span>
                    <span class="cell-secondary">
                      {{ a.causer?.name ?? 'System' }} · {{ humanize(a.module) }}
                      @if (a.subject_type) { · {{ a.subject_type }} #{{ a.subject_id }} }
                    </span>
                  </span>
                  @if (a.event) {
                    <app-status-chip [value]="a.event" />
                  }
                  <span class="when" [title]="(a.created_at | appDate: true)">{{ a.created_at | relativeTime }}</span>
                  <mat-icon class="chevron" [svgIcon]="expanded() === a.id ? 'keyboard_arrow_up' : 'keyboard_arrow_down'" />
                </button>

                @if (expanded() === a.id) {
                  <div class="details">
                    @if (changes(a).length) {
                      <table class="diff">
                        <tr><th>Field</th><th>Before</th><th></th><th>After</th></tr>
                        @for (c of changes(a); track c.field) {
                          <tr>
                            <td class="field">{{ c.field }}</td>
                            <td class="old">{{ c.old }}</td>
                            <td><mat-icon svgIcon="arrow_right_alt" /></td>
                            <td class="new">{{ c.new }}</td>
                          </tr>
                        }
                      </table>
                    }
                    @if (a.context) {
                      <pre class="context">{{ stringify(a.context) }}</pre>
                    }
                    <p class="subtle small meta">
                      {{ a.created_at | appDate: true }}
                      @if (a.ip) { · IP {{ a.ip }} }
                      @if (a.user_agent) { · {{ a.user_agent }} }
                    </p>
                  </div>
                }
              </li>
            }
          </ol>
          <mat-paginator [length]="page()!.meta.total" [pageIndex]="q.page() - 1" [pageSize]="q.perPage()"
            [pageSizeOptions]="[25, 50, 100]" (page)="q.setPage($event)" showFirstLastButtons />
        }
      </div>
    </div>
  `,
  styles: `
    .range { width: 250px; }
    .feed { list-style: none; margin: 0; padding: 0; }
    .feed li { border-bottom: 1px solid var(--mb-border); }
    .feed li.open { background: var(--mb-surface-2); }
    .entry { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 20px; border: 0; background: transparent;
      font: inherit; color: inherit; text-align: left; cursor: pointer; }
    .entry:hover { background: var(--mb-hover); }
    .icon { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 9px; flex: none; background: var(--mb-neutral-soft); color: var(--mb-text-2); }
    .icon mat-icon { width: 18px; height: 18px; }
    .main { display: flex; flex-direction: column; flex: 1; min-width: 0; }
    .desc { font-weight: 520; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .when { font-size: 12.5px; color: var(--mb-text-3); white-space: nowrap; min-width: 90px; text-align: right; }
    .chevron { color: var(--mb-text-3); width: 20px; height: 20px; }
    .details { padding: 0 20px 16px 64px; }
    .diff { border-collapse: collapse; font-size: 13px; width: 100%; max-width: 760px; }
    .diff th { text-align: left; font-size: 11.5px; color: var(--mb-text-3); font-weight: 600; padding: 4px 8px; }
    .diff td { padding: 6px 8px; border-top: 1px solid var(--mb-border); vertical-align: top; overflow-wrap: anywhere; }
    .diff mat-icon { width: 16px; height: 16px; color: var(--mb-text-3); }
    .field { font-family: ui-monospace, monospace; font-size: 12px; color: var(--mb-text-2); white-space: nowrap; }
    .old { color: var(--mb-expense); text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--mb-expense) 40%, transparent); }
    .new { color: var(--mb-income); }
    .context { margin: 10px 0 0; padding: 10px 12px; border-radius: 8px; background: var(--mb-surface); border: 1px solid var(--mb-border);
      font-size: 12px; overflow-x: auto; }
    .meta { margin: 10px 0 0; overflow-wrap: anywhere; }
    @media (max-width: 700px) { .details { padding-left: 20px; } app-status-chip { display: none; } }
  `,
})
export class ActivityLog {
  protected readonly q = injectListQuery({ sort: '-created_at', perPage: 25, filters: ['module', 'event', 'date_from', 'date_to'] as const });
  protected readonly expanded = signal<number | null>(null);
  protected readonly humanize = humanize;

  protected readonly list = httpResource<Paginated<Activity>>(() => ({ url: `${API}/activity-logs`, params: this.q.params() }));
  protected readonly page = latestValue(this.list);
  private readonly facetResource = httpResource<{ modules: string[]; events: string[] }>(() => `${API}/activity-logs/modules`);
  protected readonly facets = computed(() => (this.facetResource.hasValue() ? this.facetResource.value() : undefined));
  protected readonly from = computed(() => fromIsoDate(this.q.filters().date_from));
  protected readonly to = computed(() => fromIsoDate(this.q.filters().date_to));

  protected iso(value: Date | null): string | null {
    return toIsoDate(value);
  }

  protected icon(module: string, event: string | null): string {
    if (event === 'logout') return 'logout';
    return MODULE_ICONS[module] ?? 'history';
  }

  protected toggle(activity: Activity): void {
    this.expanded.update((id) => (id === activity.id ? null : activity.id));
  }

  /** Field-level before/after pairs from the stored change set. */
  protected changes(activity: Activity): ChangeRow[] {
    const before = activity.changes.old ?? {};
    const after = activity.changes.new ?? {};
    const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    return fields.map((field) => ({ field, old: show(before[field]), new: show(after[field]) }));
  }

  protected stringify(value: unknown): string {
    return JSON.stringify(value, null, 2);
  }
}

function show(value: unknown): string {
  if (value === undefined) return '';
  if (value === null || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
