import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatTableModule } from '@angular/material/table';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { cleanParams } from '@core/http/api';
import { Customer, Paginated, Transaction } from '@core/models/api';
import { ConfirmService } from '@core/services/confirm.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { StatCard } from '@shared/components/stat-card';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { CanDirective } from '@shared/directives/can.directive';
import { AppDatePipe, LabelPipe, MoneyPipe } from '@shared/pipes/format.pipes';
import { latestValue } from '@shared/utils/list-query';
import { resourceApi } from '@shared/utils/resource-api';
import { CustomerDialog } from './customer-dialog';

@Component({
  selector: 'app-customer-detail',
  imports: [
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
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
    LabelPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      @if (resource.error(); as error) {
        <div class="card">
          @if (notFound()) {
            <app-empty-state icon="storefront" title="Customer not found" message="This customer may have been deleted.">
              <a mat-flat-button routerLink="/customers">Back to customers</a>
            </app-empty-state>
          } @else {
            <app-error-state [error]="error" (retry)="resource.reload()" />
          }
        </div>
      } @else if (customer(); as c) {
        <app-page-header [title]="c.display_name" [crumbs]="[{ label: 'Customers', link: '/customers' }, { label: c.customer_number }]">
          <app-status-chip [value]="c.status" />
          <button mat-stroked-button *appCan="'customers.update'" (click)="edit(c)"><mat-icon svgIcon="edit" /> Edit</button>
          <button mat-stroked-button class="danger" *appCan="'customers.delete'" (click)="remove(c)"><mat-icon svgIcon="delete" /> Delete</button>
        </app-page-header>

        <section class="grid grid-3">
          <app-stat-card label="Lifetime revenue" icon="payments" tone="income" [value]="c.stats?.lifetime_revenue | money" />
          <app-stat-card label="Transactions" icon="receipt_long" [value]="c.stats?.transactions_count ?? 0" />
          <app-stat-card label="Last activity" icon="event" tone="warning" [value]="c.stats?.last_transaction_date | appDate" />
        </section>

        <div class="layout">
          <section class="card">
            <div class="card-header"><h3>Details</h3></div>
            <dl class="facts single">
              <div><dt>Type</dt><dd>{{ c.type | label: 'customer_types' }}</dd></div>
              @if (c.type === 'company') {
                <div><dt>Contact person</dt><dd>{{ c.name }}</dd></div>
              }
              <div><dt>Email</dt><dd>@if (c.email) { <a [href]="'mailto:' + c.email">{{ c.email }}</a> } @else { — }</dd></div>
              <div><dt>Phone</dt><dd>{{ c.phone || '—' }}</dd></div>
              <div><dt>Website</dt><dd>@if (c.website) { <a [href]="c.website" target="_blank" rel="noopener">{{ c.website }}</a> } @else { — }</dd></div>
              <div><dt>Tax number</dt><dd>{{ c.tax_number || '—' }}</dd></div>
              <div><dt>Address</dt><dd class="pre">{{ address() || '—' }}</dd></div>
              @if (c.notes) {
                <div><dt>Notes</dt><dd class="pre">{{ c.notes }}</dd></div>
              }
              <div><dt>Customer since</dt><dd>{{ c.created_at | appDate }}</dd></div>
            </dl>
          </section>

          <section class="card table-card">
            <div class="card-header">
              <h3>Transaction history</h3>
              <mat-button-toggle-group [value]="type()" (change)="setType($event.value)" hideSingleSelectionIndicator>
                <mat-button-toggle value="">All</mat-button-toggle>
                <mat-button-toggle value="income">Income</mat-button-toggle>
                <mat-button-toggle value="expense">Expense</mat-button-toggle>
              </mat-button-toggle-group>
            </div>
            @if (!canSeeTransactions) {
              <app-empty-state icon="lock" title="Transactions are hidden" message="Your role cannot view financial transactions." />
            } @else if (transactions.error()) {
              <app-error-state [error]="transactions.error()" (retry)="transactions.reload()" />
            } @else if (!txPage()) {
              <app-table-skeleton [rows]="5" />
            } @else if (txPage()!.data.length === 0) {
              <app-empty-state icon="receipt_long" title="No transactions yet" />
            } @else {
              <div class="table-scroll" [class.reloading]="transactions.isLoading()">
                <table mat-table [dataSource]="txPage()!.data">
                  <ng-container matColumnDef="date">
                    <th mat-header-cell *matHeaderCellDef>Date</th>
                    <td mat-cell *matCellDef="let t" class="tabular">{{ t.transaction_date | appDate }}</td>
                  </ng-container>
                  <ng-container matColumnDef="description">
                    <th mat-header-cell *matHeaderCellDef>Description</th>
                    <td mat-cell *matCellDef="let t">
                      <div class="stack-tight">
                        <span>{{ t.description }}</span>
                        <span class="cell-secondary mono">{{ t.reference }} · {{ t.category?.name }}</span>
                      </div>
                    </td>
                  </ng-container>
                  <ng-container matColumnDef="amount">
                    <th mat-header-cell *matHeaderCellDef class="num">Amount</th>
                    <td mat-cell *matCellDef="let t" class="num" [class]="t.type">{{ t.type === 'expense' ? '−' : '' }}{{ t.amount | money }}</td>
                  </ng-container>
                  <tr mat-header-row *matHeaderRowDef="['date', 'description', 'amount']"></tr>
                  <tr mat-row *matRowDef="let t; columns: ['date', 'description', 'amount']"></tr>
                </table>
              </div>
              <mat-paginator [length]="txPage()!.meta.total" [pageIndex]="txPageIndex()" [pageSize]="10" (page)="setTxPage($event)" />
            }
          </section>
        </div>
      } @else {
        <div class="grid grid-3"><app-stat-card label="Lifetime revenue" [loading]="true" /><app-stat-card label="Transactions" [loading]="true" /><app-stat-card label="Last activity" [loading]="true" /></div>
      }
    </div>
  `,
  styles: `
    // icons: payments event
    .layout { display: grid; grid-template-columns: 340px minmax(0, 1fr); gap: 16px; align-items: start; }
    @media (max-width: 1000px) { .layout { grid-template-columns: minmax(0, 1fr); } }
    .facts.single { grid-template-columns: minmax(0, 1fr); gap: 14px; }
    .pre { white-space: pre-line; }
    .danger { color: var(--mb-expense); }
  `,
})
export class CustomerDetail {
  readonly id = input.required<string>();

  private readonly api = resourceApi<Customer>('customers');
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly canSeeTransactions = inject(AuthService).can('transactions.view');

  protected readonly type = signal('');
  protected readonly txPageIndex = signal(0);

  protected readonly resource = httpResource<Customer>(() => this.api.itemUrl(this.id()));
  protected readonly customer = computed(() => (this.resource.hasValue() ? this.resource.value() : undefined));
  protected readonly notFound = computed(() => (this.resource.error() as { status?: number } | undefined)?.status === 404);

  protected readonly transactions = httpResource<Paginated<Transaction>>(() =>
    this.canSeeTransactions
      ? {
          url: `${this.api.itemUrl(this.id())}/transactions`,
          params: cleanParams({ 'filter[type]': this.type(), page: this.txPageIndex() + 1, per_page: 10 }),
        }
      : undefined,
  );
  protected readonly txPage = latestValue(this.transactions);

  protected readonly address = computed(() => {
    const c = this.customer();
    if (!c) return '';
    const cityLine = [c.city, c.region, c.postal_code].filter(Boolean).join(', ');
    return [c.address_line1, c.address_line2, cityLine, c.country].filter(Boolean).join('\n');
  });

  protected setType(type: string): void {
    this.type.set(type);
    this.txPageIndex.set(0);
  }

  protected setTxPage(event: PageEvent): void {
    this.txPageIndex.set(event.pageIndex);
  }

  protected edit(customer: Customer): void {
    this.dialog
      .open(CustomerDialog, { data: customer, width: '640px' })
      .afterClosed()
      .subscribe((saved?: Customer) => {
        if (!saved) return;
        this.toast.success('Customer updated.');
        this.resource.reload();
      });
  }

  protected remove(customer: Customer): void {
    this.confirm
      .ask({
        title: `Delete ${customer.display_name}?`,
        message: 'The customer is archived. Their past transactions stay in the books and in reports.',
        confirmText: 'Delete customer',
        destructive: true,
      })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.remove(customer.id).subscribe(() => {
          this.toast.success(`${customer.display_name} was deleted.`);
          void this.router.navigate(['/customers']);
        });
      });
  }
}
