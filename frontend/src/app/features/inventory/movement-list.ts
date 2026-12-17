import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { API } from '@core/http/api';
import { Paginated, StockMovement } from '@core/models/api';
import { OptionsService } from '@core/services/options.service';
import { PageHeader } from '@shared/components/page-header';
import { SearchInput } from '@shared/components/search-input';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { AppDatePipe, LabelPipe, MoneyPipe, NumberPipe } from '@shared/pipes/format.pipes';
import { fromIsoDate, toIsoDate } from '@shared/utils/forms';
import { injectListQuery, latestValue } from '@shared/utils/list-query';

// icons: filter_alt_off
@Component({
  selector: 'app-movement-list',
  imports: [
    RouterLink,
    MatTableModule,
    MatSortModule,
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
    LabelPipe,
    MoneyPipe,
    NumberPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Stock movements" subtitle="The complete inventory ledger: purchases, sales, returns, write-offs and count adjustments."
        [crumbs]="[{ label: 'Inventory', link: '/inventory/products' }, { label: 'Movements' }]" />

      <div class="card table-card">
        <div class="list-toolbar">
          <app-search-input placeholder="Search by reference…" [value]="q.search()" (search)="q.setSearch($event)" />
          <mat-select class="filter-select" placeholder="All types" [value]="q.filters().type" (selectionChange)="q.setFilter('type', $event.value)">
            <mat-option value="">All types</mat-option>
            @for (o of options()?.stock_movement_types; track o.value) {
              <mat-option [value]="o.value">{{ o.label }}</mat-option>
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
          <app-empty-state icon="swap_vert" title="No movements match" message="Try a different search or date range." />
        } @else {
          <div class="table-scroll" [class.reloading]="list.isLoading()">
            <table mat-table [dataSource]="page()!.data" matSort [matSortActive]="q.sortActive()" [matSortDirection]="q.sortDirection()"
              (matSortChange)="q.setSort($event)" matSortDisableClear>
              <ng-container matColumnDef="created_at">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Date</th>
                <td mat-cell *matCellDef="let m" class="tabular nowrap">{{ m.created_at | appDate: true }}</td>
              </ng-container>
              <ng-container matColumnDef="product">
                <th mat-header-cell *matHeaderCellDef>Product</th>
                <td mat-cell *matCellDef="let m">
                  <div class="stack-tight">
                    <a class="cell-primary" [routerLink]="['/inventory/products', m.product_id]">{{ m.product?.name }}</a>
                    <span class="cell-secondary mono">{{ m.product?.sku }}</span>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="type">
                <th mat-header-cell *matHeaderCellDef>Type</th>
                <td mat-cell *matCellDef="let m"><app-status-chip [value]="m.type" [label]="m.type | label: 'stock_movement_types'" /></td>
              </ng-container>
              <ng-container matColumnDef="reference">
                <th mat-header-cell *matHeaderCellDef>Reference</th>
                <td mat-cell *matCellDef="let m">
                  <div class="stack-tight">
                    <span class="mono">{{ m.reference || '—' }}</span>
                    <span class="cell-secondary ellipsis notes">{{ m.notes }}</span>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="quantity_change">
                <th mat-header-cell *matHeaderCellDef mat-sort-header class="num">Change</th>
                <td mat-cell *matCellDef="let m" class="num qty" [class.income]="m.quantity_change > 0" [class.expense]="m.quantity_change < 0">
                  {{ m.quantity_change > 0 ? '+' : '' }}{{ m.quantity_change | num }}
                </td>
              </ng-container>
              <ng-container matColumnDef="value">
                <th mat-header-cell *matHeaderCellDef class="num">Value</th>
                <td mat-cell *matCellDef="let m" class="num muted">{{ m.value | money }}</td>
              </ng-container>
              <ng-container matColumnDef="balance_after">
                <th mat-header-cell *matHeaderCellDef class="num">Balance</th>
                <td mat-cell *matCellDef="let m" class="num">{{ m.balance_after | num }}</td>
              </ng-container>
              <ng-container matColumnDef="user">
                <th mat-header-cell *matHeaderCellDef>By</th>
                <td mat-cell *matCellDef="let m" class="muted nowrap">{{ m.user?.name }}</td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="columns"></tr>
              <tr mat-row *matRowDef="let m; columns: columns"></tr>
            </table>
          </div>
          <mat-paginator [length]="page()!.meta.total" [pageIndex]="q.page() - 1" [pageSize]="q.perPage()"
            [pageSizeOptions]="[25, 50, 100]" (page)="q.setPage($event)" showFirstLastButtons />
        }
      </div>
    </div>
  `,
  styles: `
    .range { width: 250px; }
    .qty { font-weight: 600; }
    .nowrap { white-space: nowrap; }
    .notes { max-width: 260px; }
  `,
})
export class MovementList {
  protected readonly options = inject(OptionsService).options;
  protected readonly q = injectListQuery({ sort: '-created_at', filters: ['type', 'date_from', 'date_to'] as const });
  protected readonly columns = ['created_at', 'product', 'type', 'reference', 'quantity_change', 'value', 'balance_after', 'user'];

  protected readonly list = httpResource<Paginated<StockMovement>>(() => ({ url: `${API}/stock-movements`, params: this.q.params() }));
  protected readonly page = latestValue(this.list);
  protected readonly from = computed(() => fromIsoDate(this.q.filters().date_from));
  protected readonly to = computed(() => fromIsoDate(this.q.filters().date_to));

  protected iso(value: Date | null): string | null {
    return toIsoDate(value);
  }
}
