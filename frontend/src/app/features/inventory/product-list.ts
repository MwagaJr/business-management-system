import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { Router, RouterLink } from '@angular/router';
import { API } from '@core/http/api';
import { Paginated, Product, ProductCategory, Valuation } from '@core/models/api';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { SearchInput } from '@shared/components/search-input';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { CanDirective } from '@shared/directives/can.directive';
import { MoneyPipe, NumberPipe } from '@shared/pipes/format.pipes';
import { injectListQuery, latestValue } from '@shared/utils/list-query';
import { ProductDialog } from './product-dialog';

// icons: filter_alt_off
@Component({
  selector: 'app-product-list',
  imports: [
    RouterLink,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatSelectModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    PageHeader,
    SearchInput,
    EmptyState,
    ErrorState,
    TableSkeleton,
    StatusChip,
    CanDirective,
    MoneyPipe,
    NumberPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Products" subtitle="Catalogue, prices and stock levels.">
        <a mat-stroked-button routerLink="/inventory/movements"><mat-icon svgIcon="swap_vert" /> Movements</a>
        <button mat-flat-button *appCan="'products.create'" (click)="create()"><mat-icon svgIcon="add" /> New product</button>
      </app-page-header>

      @if (totals(); as t) {
        <section class="pills">
          <button class="pill" [class.on]="!q.filters().low_stock" (click)="q.setFilter('low_stock', null)">
            <strong>{{ t.products }}</strong> products · {{ t.value | money: 'compact' }} in stock
          </button>
          <button class="pill warn" [class.on]="q.filters().low_stock === '1'" (click)="q.setFilter('low_stock', '1')">
            <mat-icon svgIcon="warning" /><strong>{{ t.low_stock }}</strong> at or below reorder level
          </button>
          <span class="pill static danger"><strong>{{ t.out_of_stock }}</strong> out of stock</span>
        </section>
      }

      <div class="card table-card">
        <div class="list-toolbar">
          <app-search-input placeholder="Search name or SKU…" [value]="q.search()" (search)="q.setSearch($event)" />
          <mat-select class="filter-select" placeholder="All categories" [value]="q.filters().category_id" (selectionChange)="q.setFilter('category_id', $event.value)">
            <mat-option value="">All categories</mat-option>
            @for (c of categories(); track c.id) {
              <mat-option [value]="'' + c.id">{{ c.name }}</mat-option>
            }
          </mat-select>
          <mat-select class="filter-select narrow" placeholder="Active & inactive" [value]="q.filters().is_active" (selectionChange)="q.setFilter('is_active', $event.value)">
            <mat-option value="">Active & inactive</mat-option>
            <mat-option value="1">Active</mat-option>
            <mat-option value="0">Inactive</mat-option>
          </mat-select>
          @if (q.activeFilterCount() || q.search()) {
            <button mat-button (click)="q.reset()"><mat-icon svgIcon="filter_alt_off" /> Clear</button>
          }
        </div>

        @if (list.error()) {
          <app-error-state [error]="list.error()" (retry)="list.reload()" />
        } @else if (!page()) {
          <app-table-skeleton />
        } @else if (page()!.data.length === 0) {
          <app-empty-state icon="inventory_2" title="No products found" message="Try a different search or clear the filters." />
        } @else {
          <div class="table-scroll" [class.reloading]="list.isLoading()">
            <table mat-table [dataSource]="page()!.data" matSort [matSortActive]="q.sortActive()" [matSortDirection]="q.sortDirection()"
              (matSortChange)="q.setSort($event)" matSortDisableClear>
              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Product</th>
                <td mat-cell *matCellDef="let p">
                  <div class="stack-tight">
                    <a class="cell-primary row-link" [class.inactive]="!p.is_active" [routerLink]="['/inventory/products', p.id]">{{ p.name }}</a>
                    <span class="cell-secondary"><span class="mono">{{ p.sku }}</span> · {{ p.category?.name }}</span>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="quantity_on_hand">
                <th mat-header-cell *matHeaderCellDef mat-sort-header class="num">On hand</th>
                <td mat-cell *matCellDef="let p" class="num">
                  <div class="stock">
                    <span>{{ p.quantity_on_hand | num }} <small class="subtle">{{ p.unit }}</small></span>
                    <span class="meter"><span [style.width.%]="meter(p)" [class]="p.stock_status"></span></span>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef>Stock</th>
                <td mat-cell *matCellDef="let p"><app-status-chip [value]="p.stock_status" /></td>
              </ng-container>
              <ng-container matColumnDef="cost_price">
                <th mat-header-cell *matHeaderCellDef mat-sort-header class="num">Avg cost</th>
                <td mat-cell *matCellDef="let p" class="num muted">{{ p.cost_price | money }}</td>
              </ng-container>
              <ng-container matColumnDef="selling_price">
                <th mat-header-cell *matHeaderCellDef mat-sort-header class="num">Price</th>
                <td mat-cell *matCellDef="let p" class="num">{{ p.selling_price | money }}</td>
              </ng-container>
              <ng-container matColumnDef="margin">
                <th mat-header-cell *matHeaderCellDef class="num">Margin</th>
                <td mat-cell *matCellDef="let p" class="num" [class.expense]="+p.margin < 0">{{ p.margin != null ? p.margin + '%' : '—' }}</td>
              </ng-container>
              <ng-container matColumnDef="stock_value">
                <th mat-header-cell *matHeaderCellDef mat-sort-header class="num">Stock value</th>
                <td mat-cell *matCellDef="let p" class="num">{{ p.stock_value | money }}</td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="columns"></tr>
              <tr mat-row *matRowDef="let p; columns: columns" class="clickable" (click)="open(p)"></tr>
            </table>
          </div>
          <mat-paginator [length]="page()!.meta.total" [pageIndex]="q.page() - 1" [pageSize]="q.perPage()"
            [pageSizeOptions]="[10, 25, 50, 100]" (page)="q.setPage($event)" showFirstLastButtons />
        }
      </div>
    </div>
  `,
  styles: `
    .pills { display: flex; flex-wrap: wrap; gap: 8px; }
    .pill { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 14px; border-radius: 999px;
      border: 1px solid var(--mb-border); background: var(--mb-surface); color: var(--mb-text-2); font: inherit; font-size: 13px; cursor: pointer; }
    .pill strong { color: var(--mb-text); }
    .pill.on { border-color: var(--mb-brand); background: var(--mb-brand-soft); color: var(--mb-brand); }
    .pill.warn mat-icon { width: 16px; height: 16px; color: var(--mb-warning); }
    .pill.warn.on { border-color: var(--mb-warning); background: var(--mb-warning-soft); color: var(--mb-warning); }
    .pill.static { cursor: default; }
    .pill.danger strong { color: var(--mb-expense); }
    .stock { display: inline-flex; flex-direction: column; align-items: flex-end; gap: 4px; }
    .meter { width: 72px; height: 4px; border-radius: 2px; background: var(--mb-neutral-soft); overflow: hidden; }
    .meter span { display: block; height: 100%; background: var(--mb-income); }
    .meter .low_stock { background: var(--mb-warning); }
    .meter .out_of_stock { background: var(--mb-expense); }
    .inactive { color: var(--mb-text-3); text-decoration: line-through; }
  `,
})
export class ProductList {
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  protected readonly q = injectListQuery({ sort: 'name', filters: ['category_id', 'is_active', 'low_stock'] as const });
  protected readonly columns = ['name', 'quantity_on_hand', 'status', 'cost_price', 'selling_price', 'margin', 'stock_value'];

  protected readonly list = httpResource<Paginated<Product>>(() => ({ url: `${API}/products`, params: this.q.params() }));
  protected readonly page = latestValue(this.list);

  private readonly categoryList = httpResource<Paginated<ProductCategory>>(() => ({ url: `${API}/product-categories`, params: { per_page: 100 } }));
  protected readonly categories = computed(() => (this.categoryList.hasValue() ? this.categoryList.value().data : []));
  private readonly valuation = httpResource<Valuation>(() => `${API}/products/valuation`);
  protected readonly totals = computed(() => (this.valuation.hasValue() ? this.valuation.value().totals : undefined));

  /** Stock level relative to twice the reorder level (a full bar = comfortably stocked). */
  protected meter(p: Product): number {
    const target = Math.max(1, p.reorder_level * 2);
    return Math.min(100, (p.quantity_on_hand / target) * 100);
  }

  protected open(product: Product): void {
    void this.router.navigate(['/inventory/products', product.id]);
  }

  protected create(): void {
    this.dialog
      .open(ProductDialog, { data: null, width: '640px' })
      .afterClosed()
      .subscribe((product?: Product) => {
        if (!product) return;
        this.toast.success(`${product.name} was added.`);
        this.open(product);
      });
  }
}
