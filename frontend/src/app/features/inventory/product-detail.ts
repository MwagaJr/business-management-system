import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { Router, RouterLink } from '@angular/router';
import { Paginated, Product, StockMovement } from '@core/models/api';
import { ConfirmService } from '@core/services/confirm.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { StatCard } from '@shared/components/stat-card';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { CanDirective } from '@shared/directives/can.directive';
import { AppDatePipe, LabelPipe, MoneyPipe, NumberPipe } from '@shared/pipes/format.pipes';
import { latestValue } from '@shared/utils/list-query';
import { resourceApi } from '@shared/utils/resource-api';
import { MovementDialog } from './movement-dialog';
import { ProductDialog } from './product-dialog';

@Component({
  selector: 'app-product-detail',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatPaginatorModule,
    PageHeader,
    StatCard,
    EmptyState,
    ErrorState,
    TableSkeleton,
    StatusChip,
    CanDirective,
    AppDatePipe,
    MoneyPipe,
    NumberPipe,
    LabelPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      @if (resource.error(); as error) {
        <div class="card">
          @if (notFound()) {
            <app-empty-state icon="inventory_2" title="Product not found" message="This product may have been deleted.">
              <a mat-flat-button routerLink="/inventory/products">Back to products</a>
            </app-empty-state>
          } @else {
            <app-error-state [error]="error" (retry)="resource.reload()" />
          }
        </div>
      } @else if (product(); as p) {
        <app-page-header [title]="p.name" [subtitle]="p.description" [crumbs]="[{ label: 'Products', link: '/inventory/products' }, { label: p.sku }]">
          <app-status-chip [value]="p.stock_status" />
          @if (!p.is_active) {
            <app-status-chip value="inactive" />
          }
          <button mat-stroked-button *appCan="'products.update'" (click)="edit(p)"><mat-icon svgIcon="edit" /> Edit</button>
          <button mat-stroked-button class="danger" *appCan="'products.delete'" (click)="remove(p)"><mat-icon svgIcon="delete" /> Delete</button>
          <button mat-flat-button *appCan="'stock.adjust'" (click)="move(p)"><mat-icon svgIcon="swap_vert" /> Record movement</button>
        </app-page-header>

        <section class="grid grid-4">
          <app-stat-card label="On hand" icon="inventory_2" [tone]="p.stock_status === 'in_stock' ? 'income' : 'warning'"
            [value]="(p.quantity_on_hand | num) + ' ' + p.unit" [hint]="'Reorder at ' + p.reorder_level" />
          <app-stat-card label="Stock value" icon="account_balance_wallet" [value]="p.stock_value | money" hint="at average cost" />
          <app-stat-card label="Average cost" icon="calculate" tone="expense" [value]="p.cost_price | money" hint="weighted average" />
          <app-stat-card label="Selling price" icon="sell" tone="income" [value]="p.selling_price | money"
            [hint]="p.margin != null ? p.margin + '% gross margin' : ''" />
        </section>

        <section class="card table-card">
          <div class="card-header">
            <div><h3>Stock ledger</h3><div class="sub">Every change to the quantity on hand, newest first. Entries cannot be edited.</div></div>
          </div>
          @if (movements.error()) {
            <app-error-state [error]="movements.error()" (retry)="movements.reload()" />
          } @else if (!ledger()) {
            <app-table-skeleton [rows]="6" />
          } @else if (ledger()!.data.length === 0) {
            <app-empty-state icon="swap_vert" title="No movements yet" message="Record a purchase to bring this product into stock." />
          } @else {
            <div class="table-scroll" [class.reloading]="movements.isLoading()">
              <table mat-table [dataSource]="ledger()!.data">
                <ng-container matColumnDef="date">
                  <th mat-header-cell *matHeaderCellDef>Date</th>
                  <td mat-cell *matCellDef="let m" class="tabular nowrap">{{ m.created_at | appDate: true }}</td>
                </ng-container>
                <ng-container matColumnDef="type">
                  <th mat-header-cell *matHeaderCellDef>Type</th>
                  <td mat-cell *matCellDef="let m"><app-status-chip [value]="m.type" [label]="m.type | label: 'stock_movement_types'" /></td>
                </ng-container>
                <ng-container matColumnDef="details">
                  <th mat-header-cell *matHeaderCellDef>Details</th>
                  <td mat-cell *matCellDef="let m">
                    <div class="stack-tight">
                      <span>{{ m.notes || '—' }}</span>
                      <span class="cell-secondary">{{ m.reference ? m.reference + ' · ' : '' }}{{ m.user?.name }}</span>
                    </div>
                  </td>
                </ng-container>
                <ng-container matColumnDef="change">
                  <th mat-header-cell *matHeaderCellDef class="num">Change</th>
                  <td mat-cell *matCellDef="let m" class="num qty" [class.income]="m.quantity_change > 0" [class.expense]="m.quantity_change < 0">
                    {{ m.quantity_change > 0 ? '+' : '' }}{{ m.quantity_change | num }}
                  </td>
                </ng-container>
                <ng-container matColumnDef="unit_cost">
                  <th mat-header-cell *matHeaderCellDef class="num">Unit cost</th>
                  <td mat-cell *matCellDef="let m" class="num muted">{{ m.unit_cost | money }}</td>
                </ng-container>
                <ng-container matColumnDef="balance">
                  <th mat-header-cell *matHeaderCellDef class="num">Balance</th>
                  <td mat-cell *matCellDef="let m" class="num"><strong>{{ m.balance_after | num }}</strong></td>
                </ng-container>
                <tr mat-header-row *matHeaderRowDef="columns"></tr>
                <tr mat-row *matRowDef="let m; columns: columns"></tr>
              </table>
            </div>
            <mat-paginator [length]="ledger()!.meta.total" [pageIndex]="pageIndex()" [pageSize]="15" (page)="setPage($event)" />
          }
        </section>
      } @else {
        <div class="grid grid-4">
          @for (i of [1, 2, 3, 4]; track i) {
            <app-stat-card label="" [loading]="true" />
          }
        </div>
      }
    </div>
  `,
  styles: `
    // icons: calculate
    .danger { color: var(--mb-expense); }
    .qty { font-weight: 600; }
    .nowrap { white-space: nowrap; }
  `,
})
export class ProductDetail {
  readonly id = input.required<string>();

  private readonly api = resourceApi<Product>('products');
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly columns = ['date', 'type', 'details', 'change', 'unit_cost', 'balance'];
  protected readonly pageIndex = signal(0);

  protected readonly resource = httpResource<Product>(() => this.api.itemUrl(this.id()));
  protected readonly product = computed(() => (this.resource.hasValue() ? this.resource.value() : undefined));
  protected readonly notFound = computed(() => (this.resource.error() as { status?: number } | undefined)?.status === 404);

  protected readonly movements = httpResource<Paginated<StockMovement>>(() => ({
    url: `${this.api.itemUrl(this.id())}/movements`,
    params: { page: this.pageIndex() + 1, per_page: 15 },
  }));
  protected readonly ledger = latestValue(this.movements);

  protected setPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
  }

  protected move(product: Product): void {
    this.dialog
      .open(MovementDialog, { data: product, width: '640px' })
      .afterClosed()
      .subscribe((result?: { movement: StockMovement; product: Product }) => {
        if (!result) return;
        this.toast.success(`Stock updated: ${result.product.quantity_on_hand} ${result.product.unit} on hand.`);
        this.resource.set(result.product);
        this.pageIndex.set(0);
        this.movements.reload();
      });
  }

  protected edit(product: Product): void {
    this.dialog
      .open(ProductDialog, { data: product, width: '640px' })
      .afterClosed()
      .subscribe((saved?: Product) => {
        if (!saved) return;
        this.toast.success('Product updated.');
        this.resource.reload();
      });
  }

  protected remove(product: Product): void {
    this.confirm
      .ask({
        title: `Delete ${product.name}?`,
        message: 'Only products with no stock on hand can be deleted. Its movement history is kept for audit.',
        confirmText: 'Delete product',
        destructive: true,
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.remove(product.id).subscribe(() => {
          this.toast.success(`${product.name} was deleted.`);
          void this.router.navigate(['/inventory/products']);
        });
      });
  }
}
