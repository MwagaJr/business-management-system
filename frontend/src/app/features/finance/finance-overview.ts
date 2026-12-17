import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { API } from '@core/http/api';
import { CategoryTotal, FinancialSummary } from '@core/models/api';
import { AppSettingsService } from '@core/services/app-settings.service';
import { PageHeader } from '@shared/components/page-header';
import { StatCard } from '@shared/components/stat-card';
import { EmptyState, ErrorState } from '@shared/components/states';
import { ChartDirective } from '@shared/directives/chart.directive';
import { MoneyPipe, NumberPipe, formatMoney } from '@shared/pipes/format.pipes';
import { baseChart, categoryAxis, donut, token, valueAxis } from '@shared/utils/charts';
import { toIsoDate } from '@shared/utils/forms';

type RangeKey = 'this_month' | 'last_month' | 'this_quarter' | 'this_year' | 'last_12_months';
type GroupBy = 'day' | 'week' | 'month';

const RANGES: { key: RangeKey; label: string; groupBy: GroupBy }[] = [
  { key: 'this_month', label: 'This month', groupBy: 'day' },
  { key: 'last_month', label: 'Last month', groupBy: 'day' },
  { key: 'this_quarter', label: 'This quarter', groupBy: 'week' },
  { key: 'this_year', label: 'Year to date', groupBy: 'month' },
  { key: 'last_12_months', label: 'Last 12 months', groupBy: 'month' },
];

function resolveRange(key: RangeKey, today = new Date()): { from: string; to: string } {
  const y = today.getFullYear();
  const m = today.getMonth();
  const iso = (d: Date) => toIsoDate(d)!;
  switch (key) {
    case 'this_month':
      return { from: iso(new Date(y, m, 1)), to: iso(today) };
    case 'last_month':
      return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)) };
    case 'this_quarter':
      return { from: iso(new Date(y, Math.floor(m / 3) * 3, 1)), to: iso(today) };
    case 'this_year':
      return { from: iso(new Date(y, 0, 1)), to: iso(today) };
    case 'last_12_months':
      return { from: iso(new Date(y, m - 11, 1)), to: iso(today) };
  }
}

@Component({
  selector: 'app-finance-overview',
  imports: [
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatSelectModule,
    MatIconModule,
    PageHeader,
    StatCard,
    EmptyState,
    ErrorState,
    ChartDirective,
    MoneyPipe,
    NumberPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Financial overview" [subtitle]="subtitle()">
        <mat-select class="filter-select" [value]="range()" (selectionChange)="setRange($event.value)" aria-label="Period">
          @for (r of ranges; track r.key) {
            <mat-option [value]="r.key">{{ r.label }}</mat-option>
          }
        </mat-select>
        <a mat-stroked-button routerLink="/finance/transactions" [queryParams]="{ date_from: dates().from, date_to: dates().to }">
          <mat-icon svgIcon="receipt_long" /> Transactions
        </a>
      </app-page-header>

      @if (summary.error()) {
        <div class="card"><app-error-state [error]="summary.error()" (retry)="summary.reload()" /></div>
      } @else {
        @let s = data();
        <section class="grid grid-4">
          <app-stat-card label="Income" icon="trending_up" tone="income" [loading]="!s" [value]="s?.totals?.income | money"
            [change]="s?.change?.income" [hint]="s?.change?.income != null ? 'vs ' + (s?.previous?.income | money: 'compact') : 'No prior-period data'" [comparison]="comparison()" />
          <app-stat-card label="Expenses" icon="trending_down" tone="expense" [inverse]="true" [loading]="!s" [value]="s?.totals?.expense | money"
            [change]="s?.change?.expense" [hint]="s?.change?.expense != null ? 'vs ' + (s?.previous?.expense | money: 'compact') : 'No prior-period data'" [comparison]="comparison()" />
          <app-stat-card label="Net result" icon="account_balance_wallet" [loading]="!s" [value]="s?.totals?.net | money"
            [change]="s?.change?.net" [hint]="s?.change?.net != null ? 'vs ' + (s?.previous?.net | money: 'compact') : 'No prior-period data'" [comparison]="comparison()" />
          <app-stat-card label="Net margin" icon="percent" tone="warning" [loading]="!s"
            [value]="s?.totals?.margin != null ? s?.totals?.margin + '%' : '—'" [hint]="(s?.totals?.transactions | num) + ' transactions'" />
        </section>

        <div class="card">
          <div class="card-header">
            <div><h2>Cash flow</h2><div class="sub">Income and expenses per {{ groupBy() }}, with the running net</div></div>
            <mat-button-toggle-group [value]="groupBy()" (change)="groupBy.set($event.value)" hideSingleSelectionIndicator aria-label="Group by">
              <mat-button-toggle value="day">Day</mat-button-toggle>
              <mat-button-toggle value="week">Week</mat-button-toggle>
              <mat-button-toggle value="month">Month</mat-button-toggle>
            </mat-button-toggle-group>
          </div>
          @if (s) {
            <div class="chart tall" [appChart]="flowChart()"></div>
          } @else {
            <div class="chart tall"><span class="skeleton" style="height: 100%"></span></div>
          }
        </div>

        <div class="grid grid-2">
          @for (block of breakdowns(); track block.type) {
            <section class="card">
              <div class="card-header"><div><h2>{{ block.title }}</h2><div class="sub">{{ block.items.length }} categories</div></div></div>
              @if (block.items.length) {
                <div class="breakdown">
                  <div class="chart donut" [appChart]="block.chart"></div>
                  <table class="mini">
                    @for (c of block.items; track c.id) {
                      <tr>
                        <td><span class="swatch" [style.background]="c.color"></span>{{ c.name }}</td>
                        <td class="num muted">{{ c.share }}%</td>
                        <td class="num">{{ c.total | money }}</td>
                      </tr>
                    }
                  </table>
                </div>
              } @else {
                <app-empty-state icon="donut_large" [title]="'No ' + block.type + ' in this period'" />
              }
            </section>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .chart.tall { height: 320px; padding: 8px 16px 12px; }
    .chart.donut { height: 220px; }
    .breakdown { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 8px; align-items: center; padding: 12px 16px 16px; }
    @media (max-width: 1200px) { .breakdown { grid-template-columns: minmax(0, 1fr); } }
    .mini { width: 100%; border-collapse: collapse; font-size: 13px; }
    .mini td { padding: 7px 4px; border-bottom: 1px solid var(--mb-border); }
    .mini tr:last-child td { border-bottom: 0; }
    .swatch { display: inline-block; width: 9px; height: 9px; border-radius: 3px; margin-right: 8px; }
  `,
})
export class FinanceOverview {
  private readonly settings = inject(AppSettingsService);
  protected readonly ranges = RANGES;
  protected readonly range = signal<RangeKey>('this_year');
  protected readonly groupBy = signal<GroupBy>('month');
  protected readonly dates = computed(() => resolveRange(this.range()));

  protected readonly summary = httpResource<FinancialSummary>(() => ({
    url: `${API}/transactions/summary`,
    params: { ...this.dates(), group_by: this.groupBy() },
  }));
  protected readonly data = computed(() => (this.summary.hasValue() ? this.summary.value() : undefined));

  protected readonly subtitle = computed(() => {
    const p = this.data()?.period;
    return p ? `${RANGES.find((r) => r.key === this.range())?.label}: ${p.from} to ${p.to}` : 'Income, expenses and margins over time.';
  });
  protected readonly comparison = computed(() => {
    const p = this.data()?.period;
    return p ? `Compared with ${p.previous_from} – ${p.previous_to}` : '';
  });

  protected setRange(key: RangeKey): void {
    this.range.set(key);
    this.groupBy.set(RANGES.find((r) => r.key === key)!.groupBy);
  }

  protected readonly flowChart = computed(() => {
    const series = this.data()?.series ?? [];
    const currency = this.settings.currency();
    const label = (iso: string) => {
      const d = new Date(`${iso}T00:00:00`);
      return this.groupBy() === 'month'
        ? d.toLocaleString('en-US', { month: 'short', year: '2-digit' })
        : d.toLocaleString('en-US', { month: 'short', day: 'numeric' });
    };
    const base = baseChart();
    return {
      ...base,
      tooltip: { ...(base['tooltip'] as object), trigger: 'axis', valueFormatter: (v: number) => formatMoney(v, currency) },
      xAxis: categoryAxis(series.map((p) => label(p.period))),
      yAxis: valueAxis(),
      series: [
        { name: 'Income', type: 'bar', data: series.map((p) => +p.income), itemStyle: { color: token('--mb-income'), borderRadius: [3, 3, 0, 0] }, barMaxWidth: 22 },
        { name: 'Expenses', type: 'bar', data: series.map((p) => +p.expense), itemStyle: { color: token('--mb-expense'), borderRadius: [3, 3, 0, 0] }, barMaxWidth: 22 },
        { name: 'Net', type: 'line', data: series.map((p) => +p.net), smooth: true, symbolSize: 5, itemStyle: { color: token('--mb-brand') } },
      ],
    };
  });

  protected readonly breakdowns = computed(() => {
    const all = this.data()?.by_category ?? [];
    const currency = this.settings.currency();
    const make = (type: 'income' | 'expense', title: string) => {
      const items = all.filter((c: CategoryTotal) => c.type === type);
      return {
        type,
        title,
        items,
        chart: donut(items.map((c) => ({ name: c.name, value: +c.total, color: c.color })), (v) => formatMoney(v, currency)),
      };
    };
    return [make('income', 'Income by category'), make('expense', 'Expenses by category')];
  });
}
