import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { API } from '@core/http/api';
import { DashboardCharts, DashboardSummary, EmploymentStatus, PeriodPreset } from '@core/models/api';
import { AppSettingsService } from '@core/services/app-settings.service';
import { PageHeader } from '@shared/components/page-header';
import { StatCard } from '@shared/components/stat-card';
import { EmptyState, ErrorState } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { ChartDirective } from '@shared/directives/chart.directive';
import { AppDatePipe, InitialsPipe, MoneyPipe, NumberPipe, formatMoney } from '@shared/pipes/format.pipes';
import { baseChart, categoryAxis, donut, monthLabel, token, valueAxis } from '@shared/utils/charts';

const PERIODS: { value: PeriodPreset; label: string }[] = [
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'year', label: 'Year' },
  { value: 'last_30_days', label: '30 days' },
];

const STATUS_ORDER: EmploymentStatus[] = ['active', 'probation', 'on_leave', 'suspended'];

@Component({
  selector: 'app-dashboard',
  imports: [
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatTooltipModule,
    PageHeader,
    StatCard,
    EmptyState,
    ErrorState,
    StatusChip,
    ChartDirective,
    MoneyPipe,
    AppDatePipe,
    NumberPipe,
    InitialsPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header [title]="greeting()" [subtitle]="subtitle()">
        @if (canView) {
          <mat-button-toggle-group [value]="period()" (change)="period.set($event.value)" hideSingleSelectionIndicator aria-label="Period">
            @for (p of periods; track p.value) {
              <mat-button-toggle [value]="p.value">{{ p.label }}</mat-button-toggle>
            }
          </mat-button-toggle-group>
        }
      </app-page-header>

      @if (!canView) {
        <div class="card">
          <app-empty-state icon="waving_hand" title="Welcome to Meridian"
            message="Your role does not include the dashboard. Use the menu to open the areas you can access." />
        </div>
      } @else if (summary.error()) {
        <div class="card"><app-error-state [error]="summary.error()" (retry)="summary.reload()" /></div>
      } @else {
        @let s = summary.hasValue() ? summary.value() : undefined;
        @let loading = summary.isLoading() && !s;

        @if (loading || s?.finance) {
          <section class="grid grid-4">
            <app-stat-card label="Revenue" icon="trending_up" tone="income" [loading]="loading"
              [value]="s?.finance?.revenue?.value | money" [change]="s?.finance?.revenue?.change"
              [comparison]="comparison()" [hint]="s?.finance?.revenue?.change != null ? 'vs ' + (s?.finance?.revenue?.previous | money: 'compact') : 'No prior-period data'" />
            <app-stat-card label="Expenses" icon="trending_down" tone="expense" [inverse]="true" [loading]="loading"
              [value]="s?.finance?.expenses?.value | money" [change]="s?.finance?.expenses?.change"
              [comparison]="comparison()" [hint]="s?.finance?.expenses?.change != null ? 'vs ' + (s?.finance?.expenses?.previous | money: 'compact') : 'No prior-period data'" />
            <app-stat-card label="Net profit" icon="account_balance_wallet" [loading]="loading"
              [value]="s?.finance?.net_profit?.value | money" [change]="s?.finance?.net_profit?.change"
              [comparison]="comparison()" [hint]="s?.finance?.net_profit?.change != null ? 'vs ' + (s?.finance?.net_profit?.previous | money: 'compact') : 'No prior-period data'" />
            <app-stat-card label="Profit margin" icon="percent" tone="warning" unit="pts" [loading]="loading"
              [value]="s?.finance?.profit_margin?.value != null ? s?.finance?.profit_margin?.value + '%' : '—'"
              [change]="s?.finance?.profit_margin?.change" [comparison]="comparison()"
              [hint]="(s?.finance?.transactions | num) + ' transactions'" />
          </section>
        }

        @if (chartsData()?.monthly; as monthly) {
          <section class="grid grid-3">
            <div class="card span-2">
              <div class="card-header">
                <div><h2>Revenue vs expenses</h2><div class="sub">Last 12 months, net profit as a line</div></div>
                <a mat-button routerLink="/finance/overview">Details</a>
              </div>
              <div class="chart tall" [appChart]="trendChart()"></div>
            </div>
            <div class="card">
              <div class="card-header"><div><h2>Where the money goes</h2><div class="sub">Expenses by category, {{ periodLabel() }}</div></div></div>
              @if (expenseItems().length) {
                <div class="chart donut" [appChart]="expenseChart()"></div>
                <ul class="legend">
                  @for (item of expenseItems().slice(0, 5); track item.id) {
                    <li>
                      <span class="swatch" [style.background]="item.color"></span>
                      <span class="ellipsis">{{ item.name }}</span>
                      <span class="spacer"></span>
                      <span class="tabular muted">{{ item.share }}%</span>
                    </li>
                  }
                </ul>
              } @else {
                <app-empty-state icon="donut_large" title="No expenses yet" message="Nothing recorded in this period." />
              }
            </div>
          </section>
        }

        <section class="grid grid-3">
          @if (s?.recent_transactions; as recent) {
            <div class="card span-2">
              <div class="card-header">
                <h2>Recent transactions</h2>
                <a mat-button routerLink="/finance/transactions">View all</a>
              </div>
              @for (t of recent; track t.id) {
                <div class="tx">
                  <span class="tx-icon" [class]="t.type"><mat-icon [svgIcon]="t.type === 'income' ? 'south_west' : 'north_east'" /></span>
                  <div class="tx-main">
                    <span class="cell-primary ellipsis">{{ t.description }}</span>
                    <span class="cell-secondary">{{ t.category?.name }} · {{ t.customer?.display_name || t.payee || t.reference }}</span>
                  </div>
                  <div class="tx-side">
                    <span class="tabular" [class]="t.type">{{ t.type === 'expense' ? '−' : '+' }}{{ t.amount | money }}</span>
                    <span class="cell-secondary">{{ t.transaction_date | appDate }}</span>
                  </div>
                </div>
              } @empty {
                <app-empty-state icon="receipt_long" title="No transactions yet" />
              }
            </div>
          }
          @if (chartsData()?.top_customers; as top) {
            <div class="card">
              <div class="card-header"><div><h2>Top customers</h2><div class="sub">By revenue, {{ periodLabel() }}</div></div></div>
              <ol class="ranking">
                @for (c of top; track c.id; let i = $index) {
                  <li>
                    <span class="avatar">{{ c.name | initials }}</span>
                    <a class="ellipsis" [routerLink]="['/customers', c.id]">{{ c.name }}</a>
                    <span class="spacer"></span>
                    <span class="tabular">{{ c.revenue | money: 'compact' }}</span>
                    <span class="bar" [style.width.%]="(+c.revenue / topRevenue()) * 100"></span>
                  </li>
                } @empty {
                  <app-empty-state icon="storefront" title="No customer revenue in this period" />
                }
              </ol>
            </div>
          }
        </section>

        <section class="grid grid-3">
          @if (s?.employees; as e) {
            <a class="card card-pad tile" routerLink="/employees">
              <div class="tile-head"><mat-icon svgIcon="badge" /> Workforce</div>
              <div class="tile-value">{{ e.headcount }} <small>employees</small></div>
              <div class="status-bar">
                @for (status of statusOrder; track status) {
                  <span [class]="status" [style.flex]="e.by_status[status] || 0"></span>
                }
              </div>
              <div class="tile-meta">
                @for (status of statusOrder; track status) {
                  @if (e.by_status[status]) {
                    <app-status-chip [value]="status" [label]="statusLabel(status) + ' ' + e.by_status[status]" />
                  }
                }
              </div>
              <div class="tile-foot">{{ e.new_hires }} new hire{{ e.new_hires === 1 ? '' : 's' }} {{ periodLabel() }}</div>
            </a>
          }
          @if (s?.customers; as c) {
            <a class="card card-pad tile" routerLink="/customers">
              <div class="tile-head"><mat-icon svgIcon="storefront" /> Customers</div>
              <div class="tile-value">{{ c.active }} <small>active</small></div>
              <div class="tile-meta">
                <app-status-chip value="lead" [label]="c.leads + ' open leads'" />
                <app-status-chip value="active" [label]="c.new.value + ' new ' + periodLabel()" />
              </div>
              <div class="tile-foot">
                @if (c.new.change !== null) {
                  {{ +c.new.change >= 0 ? '+' : '' }}{{ c.new.change }}% new customers vs previous period
                } @else {
                  No new customers in the previous period
                }
              </div>
            </a>
          }
          @if (s?.inventory; as inv) {
            <a class="card card-pad tile" routerLink="/inventory/products">
              <div class="tile-head"><mat-icon svgIcon="inventory_2" /> Inventory</div>
              <div class="tile-value">{{ inv.value | money: 'compact' }} <small>stock value</small></div>
              <div class="tile-meta">
                <app-status-chip value="low_stock" [label]="inv.low_stock + ' low stock'" />
                <app-status-chip value="out_of_stock" [label]="inv.out_of_stock + ' out of stock'" />
              </div>
              <div class="tile-foot">{{ inv.units | num }} units across {{ inv.products }} products</div>
            </a>
          }
        </section>
      }
    </div>
  `,
  styles: `
    // icons: south_west north_east
    .chart { width: 100%; }
    .chart.tall { height: 300px; padding: 8px 16px 12px; }
    .chart.donut { height: 190px; margin-top: 8px; }
    .legend { list-style: none; margin: 0; padding: 8px 20px 16px; display: grid; gap: 6px; font-size: 13px; }
    .legend li { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .swatch { width: 10px; height: 10px; border-radius: 3px; flex: none; }

    .tx { display: flex; align-items: center; gap: 12px; padding: 10px 20px; border-bottom: 1px solid var(--mb-border); }
    .tx:last-child { border-bottom: 0; }
    .tx-icon { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 9px; flex: none; }
    .tx-icon mat-icon { width: 18px; height: 18px; }
    .tx-icon.income { background: var(--mb-income-soft); color: var(--mb-income); }
    .tx-icon.expense { background: var(--mb-expense-soft); color: var(--mb-expense); }
    .tx-main { display: flex; flex-direction: column; min-width: 0; flex: 1; }
    .tx-side { display: flex; flex-direction: column; align-items: flex-end; font-weight: 600; }

    .ranking { list-style: none; margin: 0; padding: 6px 0; }
    .ranking li { position: relative; display: flex; align-items: center; gap: 10px; padding: 9px 20px; font-size: 13.5px; }
    .ranking a { color: var(--mb-text); font-weight: 520; min-width: 0; }
    .ranking .bar { position: absolute; left: 20px; bottom: 3px; height: 2px; border-radius: 2px; background: var(--mb-brand); opacity: 0.35; max-width: calc(100% - 40px); }
    .avatar { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; flex: none;
      background: var(--mb-brand-soft); color: var(--mb-brand); font-size: 11px; font-weight: 650; }

    .tile { display: flex; flex-direction: column; gap: 10px; color: inherit; text-decoration: none !important; transition: border-color 120ms; }
    .tile:hover { border-color: var(--mb-border-strong); }
    .tile-head { display: flex; align-items: center; gap: 8px; font-weight: 600; color: var(--mb-text-2); font-size: 13px; }
    .tile-head mat-icon { width: 18px; height: 18px; }
    .tile-value { font-size: 26px; font-weight: 680; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
    .tile-value small { font-size: 13px; font-weight: 500; color: var(--mb-text-3); letter-spacing: 0; }
    .tile-meta { display: flex; flex-wrap: wrap; gap: 6px; }
    .tile-foot { font-size: 12.5px; color: var(--mb-text-3); margin-top: auto; }
    .status-bar { display: flex; height: 8px; border-radius: 4px; overflow: hidden; gap: 2px; background: var(--mb-neutral-soft); }
    .status-bar .active { background: var(--mb-income); }
    .status-bar .probation { background: var(--mb-info); }
    .status-bar .on_leave { background: var(--mb-warning); }
    .status-bar .suspended { background: var(--mb-expense); }
  `,
})
export class Dashboard {
  private readonly auth = inject(AuthService);
  private readonly settings = inject(AppSettingsService);

  protected readonly canView = this.auth.can('dashboard.view');
  protected readonly periods = PERIODS;
  protected readonly statusOrder = STATUS_ORDER;
  protected readonly period = signal<PeriodPreset>('month');

  protected readonly summary = httpResource<DashboardSummary>(() =>
    this.canView ? { url: `${API}/dashboard/summary`, params: { period: this.period() } } : undefined,
  );
  protected readonly charts = httpResource<DashboardCharts>(() =>
    this.canView ? { url: `${API}/dashboard/charts`, params: { period: this.period(), months: 12 } } : undefined,
  );

  protected readonly chartsData = computed(() => (this.charts.hasValue() ? this.charts.value() : undefined));

  protected readonly greeting = computed(() => {
    const hour = new Date().getHours();
    const part = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const first = this.auth.user()?.name.split(' ')[0];
    return first ? `${part}, ${first}` : part;
  });

  protected readonly periodLabel = computed(
    () =>
      ({ month: 'this month', quarter: 'this quarter', year: 'this year', last_30_days: 'in the last 30 days' })[
        this.period() as 'month'
      ] ?? '',
  );

  protected readonly subtitle = computed(() => `Here's how ${this.settings.companyName()} is doing ${this.periodLabel()}.`);

  protected readonly comparison = computed(() => {
    const p = this.summary.hasValue() ? this.summary.value()?.period : undefined;
    return p ? `Compared with ${p.previous_from} – ${p.previous_to}` : '';
  });

  protected readonly expenseItems = computed(() => this.chartsData()?.expense_by_category ?? []);
  protected readonly topRevenue = computed(() =>
    Math.max(1, ...(this.chartsData()?.top_customers ?? []).map((c) => Number(c.revenue))),
  );

  protected readonly trendChart = computed(() => {
    const monthly = this.chartsData()?.monthly ?? [];
    const currency = this.settings.currency();
    const crossesYear = new Set(monthly.map((m) => m.period.slice(0, 4))).size > 1;
    const base = baseChart();
    return {
      ...base,
      tooltip: {
        ...(base['tooltip'] as object),
        trigger: 'axis',
        valueFormatter: (v: number) => formatMoney(v, currency),
      },
      xAxis: categoryAxis(monthly.map((m) => monthLabel(m.period, crossesYear))),
      yAxis: valueAxis(),
      series: [
        { name: 'Revenue', type: 'bar', data: monthly.map((m) => +m.income), itemStyle: { color: token('--mb-brand'), borderRadius: [4, 4, 0, 0] }, barGap: '15%', barMaxWidth: 18 },
        { name: 'Expenses', type: 'bar', data: monthly.map((m) => +m.expense), itemStyle: { color: token('--mb-border-strong'), borderRadius: [4, 4, 0, 0] }, barMaxWidth: 18 },
        { name: 'Net profit', type: 'line', data: monthly.map((m) => +m.net), smooth: true, symbol: 'circle', symbolSize: 6, lineStyle: { width: 2.5 }, itemStyle: { color: token('--mb-income') } },
      ],
    };
  });

  protected readonly expenseChart = computed(() =>
    donut(
      this.expenseItems().map((c) => ({ name: c.name, value: +c.total, color: c.color })),
      (v) => formatMoney(v, this.settings.currency()),
    ),
  );

  protected statusLabel(status: string): string {
    return status === 'on_leave' ? 'On leave' : status.charAt(0).toUpperCase() + status.slice(1);
  }
}
