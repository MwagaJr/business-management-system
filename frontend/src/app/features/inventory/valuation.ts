import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { API } from '@core/http/api';
import { Paginated, Product, Valuation as ValuationData } from '@core/models/api';
import { AppSettingsService } from '@core/services/app-settings.service';
import { PageHeader } from '@shared/components/page-header';
import { StatCard } from '@shared/components/stat-card';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { ChartDirective } from '@shared/directives/chart.directive';
import { MoneyPipe, NumberPipe, formatMoney } from '@shared/pipes/format.pipes';
import { PALETTE, baseChart, token } from '@shared/utils/charts';

@Component({
  selector: 'app-valuation',
  imports: [RouterLink, MatTableModule, MatButtonModule, MatIconModule, PageHeader, StatCard, EmptyState, ErrorState, TableSkeleton, StatusChip, ChartDirective, MoneyPipe, NumberPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Inventory valuation" subtitle="What the stock on hand is worth at weighted average cost, and what needs reordering."
        [crumbs]="[{ label: 'Inventory', link: '/inventory/products' }, { label: 'Valuation' }]" />

      @if (valuation.error()) {
        <div class="card"><app-error-state [error]="valuation.error()" (retry)="valuation.reload()" /></div>
      } @else {
        @let v = data();
        <section class="grid grid-4">
          <app-stat-card label="Stock value" icon="account_balance_wallet" [loading]="!v" [value]="v?.totals?.value | money" />
          <app-stat-card label="Units on hand" icon="inventory_2" [loading]="!v" [value]="v?.totals?.units | num" [hint]="v?.totals?.products + ' products'" />
          <app-stat-card label="Low stock" icon="warning" tone="warning" [loading]="!v" [value]="v?.totals?.low_stock ?? 0" hint="at or below reorder level" />
          <app-stat-card label="Out of stock" icon="block" tone="expense" [loading]="!v" [value]="v?.totals?.out_of_stock ?? 0" hint="active products" />
        </section>

        <div class="grid grid-3">
          <section class="card span-2">
            <div class="card-header"><div><h2>Value by category</h2><div class="sub">Share of total stock value</div></div></div>
            @if (v) {
              <div class="chart" [appChart]="categoryChart()"></div>
              <table class="mini">
                <tr><th>Category</th><th class="num">Products</th><th class="num">Units</th><th class="num">Value</th><th class="num">Share</th></tr>
                @for (c of v.by_category; track c.id) {
                  <tr>
                    <td><a [routerLink]="['/inventory/products']" [queryParams]="{ category_id: c.id }">{{ c.name }}</a></td>
                    <td class="num">{{ c.products }}</td>
                    <td class="num">{{ c.units | num }}</td>
                    <td class="num">{{ c.value | money }}</td>
                    <td class="num muted">{{ c.share }}%</td>
                  </tr>
                }
              </table>
            } @else {
              <app-table-skeleton [rows]="6" />
            }
          </section>

          <section class="card">
            <div class="card-header">
              <div><h2>Reorder list</h2><div class="sub">Lowest cover first</div></div>
              <a mat-button routerLink="/inventory/products" [queryParams]="{ low_stock: 1 }">All</a>
            </div>
            @if (lowStock(); as items) {
              @for (p of items; track p.id) {
                <a class="reorder" [routerLink]="['/inventory/products', p.id]">
                  <div class="stack-tight">
                    <span class="cell-primary ellipsis">{{ p.name }}</span>
                    <span class="cell-secondary mono">{{ p.sku }}</span>
                  </div>
                  <span class="spacer"></span>
                  <div class="stack-tight right">
                    <span class="tabular"><strong>{{ p.quantity_on_hand }}</strong> / {{ p.reorder_level }}</span>
                    <app-status-chip [value]="p.stock_status" />
                  </div>
                </a>
              } @empty {
                <app-empty-state icon="task_alt" title="Everything is well stocked" />
              }
            } @else {
              <app-table-skeleton [rows]="5" />
            }
          </section>
        </div>
      }
    </div>
  `,
  styles: `
    // icons: block task_alt
    .chart { height: 260px; padding: 8px 16px 0; }
    .mini { width: 100%; border-collapse: collapse; font-size: 13px; }
    .mini th { text-align: left; font-size: 11.5px; text-transform: uppercase; letter-spacing: .04em; color: var(--mb-text-3); font-weight: 600; }
    .mini th, .mini td { padding: 9px 20px; border-top: 1px solid var(--mb-border); }
    .reorder { display: flex; align-items: center; gap: 10px; padding: 10px 20px; border-bottom: 1px solid var(--mb-border); color: inherit; text-decoration: none !important; }
    .reorder:hover { background: var(--mb-hover); }
    .reorder:last-child { border-bottom: 0; }
    .right { align-items: flex-end; gap: 4px; }
  `,
})
export class Valuation {
  private readonly settings = inject(AppSettingsService);
  protected readonly valuation = httpResource<ValuationData>(() => `${API}/products/valuation`);
  protected readonly data = computed(() => (this.valuation.hasValue() ? this.valuation.value() : undefined));
  private readonly lowStockList = httpResource<Paginated<Product>>(() => ({ url: `${API}/products/low-stock`, params: { per_page: 12 } }));
  protected readonly lowStock = computed(() => (this.lowStockList.hasValue() ? this.lowStockList.value().data : undefined));

  protected readonly categoryChart = computed(() => {
    const rows = [...(this.data()?.by_category ?? [])].sort((a, b) => +a.value - +b.value);
    const currency = this.settings.currency();
    const base = baseChart();
    return {
      ...base,
      legend: { show: false },
      grid: { left: 8, right: 56, top: 8, bottom: 8, outerBoundsMode: 'same', outerBoundsContain: 'axisLabel' },
      tooltip: { ...(base['tooltip'] as object), trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => formatMoney(v, currency) },
      xAxis: { type: 'value', show: false },
      yAxis: { type: 'category', data: rows.map((r) => r.name), axisTick: { show: false }, axisLine: { show: false }, axisLabel: { color: token('--mb-text-2') } },
      series: [
        {
          type: 'bar',
          data: rows.map((r, i) => ({ value: +r.value, itemStyle: { color: PALETTE[(rows.length - 1 - i) % PALETTE.length], borderRadius: [0, 4, 4, 0] } })),
          barMaxWidth: 16,
          label: { show: true, position: 'right', color: token('--mb-text-2'), formatter: (p: { value: number }) => formatMoney(p.value, currency, true) },
        },
      ],
    };
  });
}
