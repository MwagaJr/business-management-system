import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { Router, RouterLink } from '@angular/router';
import { API } from '@core/http/api';
import { Customer, Paginated } from '@core/models/api';
import { OptionsService } from '@core/services/options.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { SearchInput } from '@shared/components/search-input';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { CanDirective } from '@shared/directives/can.directive';
import { AppDatePipe, MoneyPipe } from '@shared/pipes/format.pipes';
import { injectListQuery, latestValue } from '@shared/utils/list-query';
import { CustomerDialog } from './customer-dialog';

// icons: filter_alt_off domain person
@Component({
  selector: 'app-customer-list',
  imports: [
    RouterLink,
    MatTableModule,
    MatSortModule,
    MatPaginatorModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    PageHeader,
    SearchInput,
    EmptyState,
    ErrorState,
    TableSkeleton,
    StatusChip,
    CanDirective,
    AppDatePipe,
    MoneyPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Customers" [subtitle]="(page()?.meta?.total ?? 0) + ' customers and leads'">
        <button mat-flat-button *appCan="'customers.create'" (click)="create()"><mat-icon svgIcon="add" /> New customer</button>
      </app-page-header>

      <div class="card table-card">
        <div class="list-toolbar">
          <app-search-input placeholder="Search name, company, email or number…" [value]="q.search()" (search)="q.setSearch($event)" />
          <mat-select class="filter-select narrow" placeholder="Any type" [value]="q.filters().type" (selectionChange)="q.setFilter('type', $event.value)">
            <mat-option value="">Any type</mat-option>
            @for (o of options()?.customer_types; track o.value) {
              <mat-option [value]="o.value">{{ o.label }}</mat-option>
            }
          </mat-select>
          <mat-select class="filter-select narrow" placeholder="Any status" [value]="q.filters().status" (selectionChange)="q.setFilter('status', $event.value)">
            <mat-option value="">Any status</mat-option>
            @for (o of options()?.customer_statuses; track o.value) {
              <mat-option [value]="o.value">{{ o.label }}</mat-option>
            }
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
          <app-empty-state icon="storefront" title="No customers found" message="Try a different search or clear the filters." />
        } @else {
          <div class="table-scroll" [class.reloading]="list.isLoading()">
            <table mat-table [dataSource]="page()!.data" matSort [matSortActive]="q.sortActive()" [matSortDirection]="q.sortDirection()"
              (matSortChange)="q.setSort($event)" matSortDisableClear>
              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Customer</th>
                <td mat-cell *matCellDef="let c">
                  <div class="person">
                    <span class="avatar" [class.company]="c.type === 'company'">
                      <mat-icon [svgIcon]="c.type === 'company' ? 'domain' : 'person'" />
                    </span>
                    <div class="stack-tight">
                      <a class="cell-primary row-link" [routerLink]="['/customers', c.id]">{{ c.display_name }}</a>
                      <span class="cell-secondary">{{ c.type === 'company' ? c.name : c.email || '—' }}</span>
                    </div>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="customer_number">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Number</th>
                <td mat-cell *matCellDef="let c" class="mono">{{ c.customer_number }}</td>
              </ng-container>
              <ng-container matColumnDef="location">
                <th mat-header-cell *matHeaderCellDef>Location</th>
                <td mat-cell *matCellDef="let c">{{ c.city ? c.city + (c.region ? ', ' + c.region : '') : '—' }}</td>
              </ng-container>
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef>Status</th>
                <td mat-cell *matCellDef="let c"><app-status-chip [value]="c.status" /></td>
              </ng-container>
              <ng-container matColumnDef="last_transaction_date">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Last activity</th>
                <td mat-cell *matCellDef="let c" class="tabular">{{ c.stats?.last_transaction_date | appDate }}</td>
              </ng-container>
              <ng-container matColumnDef="lifetime_revenue">
                <th mat-header-cell *matHeaderCellDef mat-sort-header class="num">Lifetime revenue</th>
                <td mat-cell *matCellDef="let c" class="num">{{ c.stats?.lifetime_revenue | money }}</td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="columns"></tr>
              <tr mat-row *matRowDef="let c; columns: columns" class="clickable" (click)="open(c)"></tr>
            </table>
          </div>
          <mat-paginator [length]="page()!.meta.total" [pageIndex]="q.page() - 1" [pageSize]="q.perPage()"
            [pageSizeOptions]="[10, 25, 50, 100]" (page)="q.setPage($event)" showFirstLastButtons />
        }
      </div>
    </div>
  `,
  styles: `
    .avatar mat-icon { width: 18px; height: 18px; }
    .avatar.company { border-radius: 9px; background: var(--mb-neutral-soft); color: var(--mb-text-2); }
  `,
})
export class CustomerList {
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  protected readonly options = inject(OptionsService).options;
  protected readonly q = injectListQuery({ sort: '-created_at', filters: ['type', 'status'] as const });
  protected readonly columns = ['name', 'customer_number', 'location', 'status', 'last_transaction_date', 'lifetime_revenue'];

  protected readonly list = httpResource<Paginated<Customer>>(() => ({ url: `${API}/customers`, params: this.q.params() }));
  protected readonly page = latestValue(this.list);

  protected open(customer: Customer): void {
    void this.router.navigate(['/customers', customer.id]);
  }

  protected create(): void {
    this.dialog
      .open(CustomerDialog, { data: null, width: '640px' })
      .afterClosed()
      .subscribe((customer?: Customer) => {
        if (!customer) return;
        this.toast.success(`${customer.display_name} was added (${customer.customer_number}).`);
        this.open(customer);
      });
  }
}
