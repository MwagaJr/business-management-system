import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { API } from '@core/http/api';
import { FinancialCategory, FinancialSummary, Paginated, Transaction } from '@core/models/api';
import { ConfirmService } from '@core/services/confirm.service';
import { OptionsService } from '@core/services/options.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { SearchInput } from '@shared/components/search-input';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { CanDirective } from '@shared/directives/can.directive';
import { AppDatePipe, LabelPipe, MoneyPipe } from '@shared/pipes/format.pipes';
import { fromIsoDate, toIsoDate } from '@shared/utils/forms';
import { injectListQuery, latestValue } from '@shared/utils/list-query';
import { resourceApi } from '@shared/utils/resource-api';
import { TransactionDialog } from './transaction-dialog';

const firstOfMonth = () => {
  const d = new Date();
  return toIsoDate(new Date(d.getFullYear(), d.getMonth(), 1))!;
};

// icons: filter_alt_off more_vert
@Component({
  selector: 'app-transaction-list',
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
    MatMenuModule,
    PageHeader,
    SearchInput,
    EmptyState,
    ErrorState,
    TableSkeleton,
    CanDirective,
    AppDatePipe,
    MoneyPipe,
    LabelPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Transactions" subtitle="Every income and expense entry in the ledger.">
        <a mat-stroked-button routerLink="/finance/overview"><mat-icon svgIcon="monitoring" /> Overview</a>
        <button mat-flat-button *appCan="'transactions.create'" (click)="edit(null)"><mat-icon svgIcon="add" /> Record transaction</button>
      </app-page-header>

      <section class="summary card">
        <div class="cell">
          <span class="label">Period</span>
          <strong>{{ rangeFrom() | appDate }} – {{ rangeTo() | appDate }}</strong>
        </div>
        <div class="cell"><span class="label">Income</span><strong class="income tabular">{{ totals()?.income | money }}</strong></div>
        <div class="cell"><span class="label">Expenses</span><strong class="expense tabular">{{ totals()?.expense | money }}</strong></div>
        <div class="cell"><span class="label">Net</span><strong class="tabular">{{ totals()?.net | money }}</strong></div>
        <div class="cell"><span class="label">Margin</span><strong class="tabular">{{ totals()?.margin != null ? totals()?.margin + '%' : '—' }}</strong></div>
      </section>

      <div class="card table-card">
        <div class="list-toolbar">
          <app-search-input placeholder="Search reference, description or payee…" [value]="q.search()" (search)="q.setSearch($event)" />
          <mat-select class="filter-select narrow" placeholder="Any type" [value]="q.filters().type" (selectionChange)="q.setFilter('type', $event.value)">
            <mat-option value="">Any type</mat-option>
            <mat-option value="income">Income</mat-option>
            <mat-option value="expense">Expense</mat-option>
          </mat-select>
          <mat-select class="filter-select" placeholder="All categories" [value]="q.filters().category_id" (selectionChange)="q.setFilter('category_id', $event.value)">
            <mat-option value="">All categories</mat-option>
            @for (c of categories(); track c.id) {
              <mat-option [value]="'' + c.id">{{ c.name }}</mat-option>
            }
          </mat-select>
          <mat-select class="filter-select narrow" placeholder="Any method" [value]="q.filters().payment_method" (selectionChange)="q.setFilter('payment_method', $event.value)">
            <mat-option value="">Any method</mat-option>
            @for (o of options()?.payment_methods; track o.value) {
              <mat-option [value]="o.value">{{ o.label }}</mat-option>
            }
          </mat-select>
          <mat-form-field class="range" subscriptSizing="dynamic">
            <mat-date-range-input [rangePicker]="range">
              <input matStartDate placeholder="From" [value]="dateFrom()" (dateChange)="q.setFilter('date_from', iso($event.value))" />
              <input matEndDate placeholder="To" [value]="dateTo()" (dateChange)="q.setFilter('date_to', iso($event.value))" />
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
          <app-empty-state icon="receipt_long" title="No transactions match" message="Try a different search, date range or filter." />
        } @else {
          <div class="table-scroll" [class.reloading]="list.isLoading()">
            <table mat-table [dataSource]="page()!.data" matSort [matSortActive]="q.sortActive()" [matSortDirection]="q.sortDirection()"
              (matSortChange)="q.setSort($event)" matSortDisableClear>
              <ng-container matColumnDef="transaction_date">
                <th mat-header-cell *matHeaderCellDef mat-sort-header>Date</th>
                <td mat-cell *matCellDef="let t" class="tabular nowrap">{{ t.transaction_date | appDate }}</td>
              </ng-container>
              <ng-container matColumnDef="description">
                <th mat-header-cell *matHeaderCellDef>Description</th>
                <td mat-cell *matCellDef="let t">
                  <div class="stack-tight">
                    <span class="cell-primary">{{ t.description }}</span>
                    <span class="cell-secondary mono">{{ t.reference }}</span>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="category">
                <th mat-header-cell *matHeaderCellDef>Category</th>
                <td mat-cell *matCellDef="let t">
                  <span class="category"><span class="dot" [style.background]="t.category?.color"></span>{{ t.category?.name }}</span>
                </td>
              </ng-container>
              <ng-container matColumnDef="party">
                <th mat-header-cell *matHeaderCellDef>Customer / payee</th>
                <td mat-cell *matCellDef="let t">
                  @if (t.customer) {
                    <a [routerLink]="['/customers', t.customer.id]" (click)="$event.stopPropagation()">{{ t.customer.display_name }}</a>
                  } @else {
                    {{ t.payee || '—' }}
                  }
                </td>
              </ng-container>
              <ng-container matColumnDef="payment_method">
                <th mat-header-cell *matHeaderCellDef>Method</th>
                <td mat-cell *matCellDef="let t" class="muted nowrap">{{ t.payment_method | label: 'payment_methods' }}</td>
              </ng-container>
              <ng-container matColumnDef="amount">
                <th mat-header-cell *matHeaderCellDef mat-sort-header class="num">Amount</th>
                <td mat-cell *matCellDef="let t" class="num amount" [class]="t.type">{{ t.type === 'expense' ? '−' : '+' }}{{ t.amount | money }}</td>
              </ng-container>
              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef></th>
                <td mat-cell *matCellDef="let t" class="actions">
                  @if (canEdit || canDelete) {
                    <button mat-icon-button [matMenuTriggerFor]="menu" aria-label="Transaction actions"><mat-icon svgIcon="more_vert" /></button>
                    <mat-menu #menu="matMenu" xPosition="before">
                      @if (canEdit) {
                        <button mat-menu-item (click)="edit(t)"><mat-icon svgIcon="edit" />Edit</button>
                      }
                      @if (canDelete) {
                        <button mat-menu-item (click)="remove(t)"><mat-icon svgIcon="delete" />Delete</button>
                      }
                    </mat-menu>
                  }
                </td>
              </ng-container>

              <tr mat-header-row *matHeaderRowDef="columns"></tr>
              <tr mat-row *matRowDef="let t; columns: columns"></tr>
            </table>
          </div>
          <mat-paginator [length]="page()!.meta.total" [pageIndex]="q.page() - 1" [pageSize]="q.perPage()"
            [pageSizeOptions]="[10, 25, 50, 100]" (page)="q.setPage($event)" showFirstLastButtons />
        }
      </div>
    </div>
  `,
  styles: `
    .summary { display: grid; grid-template-columns: 1.4fr repeat(4, 1fr); }
    .summary .cell { display: flex; flex-direction: column; gap: 2px; padding: 14px 20px; border-right: 1px solid var(--mb-border); min-width: 0; }
    .summary .cell:last-child { border-right: 0; }
    .summary .label { font-size: 12px; color: var(--mb-text-3); font-weight: 560; }
    .summary strong { font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    @media (max-width: 900px) { .summary { grid-template-columns: 1fr 1fr; } .summary .cell { border-bottom: 1px solid var(--mb-border); } }
    .range { width: 250px; }
    .category { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
    .dot { width: 8px; height: 8px; border-radius: 50%; }
    .amount { font-weight: 600; }
    .nowrap { white-space: nowrap; }
    .actions { width: 48px; }
  `,
})
export class TransactionList {
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly api = resourceApi<Transaction>('transactions');
  protected readonly options = inject(OptionsService).options;

  protected readonly canEdit = this.auth.can('transactions.update');
  protected readonly canDelete = this.auth.can('transactions.delete');
  protected readonly q = injectListQuery({
    sort: '-transaction_date',
    filters: ['type', 'category_id', 'payment_method', 'date_from', 'date_to'] as const,
  });
  protected readonly columns = ['transaction_date', 'description', 'category', 'party', 'payment_method', 'amount', 'actions'];

  protected readonly list = httpResource<Paginated<Transaction>>(() => ({ url: this.api.url, params: this.q.params() }));
  protected readonly page = latestValue(this.list);

  private readonly categoryList = httpResource<Paginated<FinancialCategory>>(() => ({
    url: `${API}/financial-categories`,
    params: { per_page: 100, sort: 'type,name' },
  }));
  protected readonly categories = computed(() => (this.categoryList.hasValue() ? this.categoryList.value().data : []));

  protected readonly dateFrom = computed(() => fromIsoDate(this.q.filters().date_from));
  protected readonly dateTo = computed(() => fromIsoDate(this.q.filters().date_to));

  /** The summary strip covers the chosen dates, or month-to-date when none are set. */
  protected readonly rangeFrom = computed(() => this.q.filters().date_from || firstOfMonth());
  protected readonly rangeTo = computed(() => this.q.filters().date_to || toIsoDate(new Date())!);
  private readonly summary = httpResource<FinancialSummary>(() => ({
    url: `${API}/transactions/summary`,
    params: { from: this.rangeFrom(), to: this.rangeTo() },
  }));
  protected readonly totals = computed(() => (this.summary.hasValue() ? this.summary.value().totals : undefined));

  protected iso(value: Date | null): string | null {
    return toIsoDate(value);
  }

  protected edit(transaction: Transaction | null): void {
    this.dialog
      .open(TransactionDialog, { data: transaction, width: '640px' })
      .afterClosed()
      .subscribe((saved?: Transaction) => {
        if (!saved) return;
        this.toast.success(transaction ? `${saved.reference} updated.` : `${saved.reference} recorded.`);
        this.refresh();
      });
  }

  protected remove(transaction: Transaction): void {
    this.confirm
      .ask({
        title: `Delete ${transaction.reference}?`,
        message: 'The transaction is removed from totals, the dashboard and reports. This is recorded in the activity log.',
        confirmText: 'Delete',
        destructive: true,
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.remove(transaction.id).subscribe(() => {
          this.toast.success(`${transaction.reference} was deleted.`);
          this.refresh();
        });
      });
  }

  private refresh(): void {
    this.list.reload();
    this.summary.reload();
  }
}
