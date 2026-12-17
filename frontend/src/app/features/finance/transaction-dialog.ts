import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { debounceTime, map, startWith } from 'rxjs';
import { API } from '@core/http/api';
import { Customer, FinancialCategory, Paginated, Transaction, TransactionType } from '@core/models/api';
import { AppSettingsService } from '@core/services/app-settings.service';
import { OptionsService } from '@core/services/options.service';
import { applyServerErrors, cleanPayload, fieldError, fromIsoDate, toIsoDate } from '@shared/utils/forms';
import { resourceApi } from '@shared/utils/resource-api';

type CustomerRef = { id: number; display_name: string; customer_number: string };

@Component({
  selector: 'app-transaction-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatDatepickerModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatButtonToggleModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data ? 'Edit ' + data.reference : 'Record a transaction' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <mat-button-toggle-group formControlName="type" class="type" [class]="type()" hideSingleSelectionIndicator aria-label="Type">
          <mat-button-toggle value="income">Income</mat-button-toggle>
          <mat-button-toggle value="expense">Expense</mat-button-toggle>
        </mat-button-toggle-group>

        <div class="form-grid">
          <mat-form-field>
            <mat-label>Amount</mat-label>
            <span matTextPrefix>{{ currencySymbol() }}&nbsp;</span>
            <input matInput type="number" min="0.01" step="0.01" formControlName="amount" class="tabular" />
            <mat-error>{{ err('amount', 'Amount') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Date</mat-label>
            <input matInput [matDatepicker]="picker" formControlName="transaction_date" [max]="today" />
            <mat-datepicker-toggle matIconSuffix [for]="picker" />
            <mat-datepicker #picker />
            <mat-error>{{ err('transaction_date', 'Date') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Category</mat-label>
            <mat-select formControlName="category_id">
              @for (c of categories(); track c.id) {
                <mat-option [value]="c.id"><span class="dot" [style.background]="c.color"></span>{{ c.name }}</mat-option>
              }
            </mat-select>
            <mat-error>{{ err('category_id', 'Category') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Payment method</mat-label>
            <mat-select formControlName="payment_method">
              @for (o of options()?.payment_methods; track o.value) {
                <mat-option [value]="o.value">{{ o.label }}</mat-option>
              }
            </mat-select>
            <mat-error>{{ err('payment_method', 'Payment method') }}</mat-error>
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>Description</mat-label>
            <input matInput formControlName="description" maxlength="500" />
            <mat-error>{{ err('description', 'Description') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Customer (optional)</mat-label>
            <input matInput [formControl]="customerSearch" [matAutocomplete]="auto" placeholder="Search customers" />
            <mat-autocomplete #auto="matAutocomplete" [displayWith]="customerLabel" (optionSelected)="pickCustomer($event.option.value)">
              @for (c of customerOptions(); track c.id) {
                <mat-option [value]="c">{{ c.display_name }} <span class="subtle small">· {{ c.customer_number }}</span></mat-option>
              }
            </mat-autocomplete>
            <mat-error>{{ err('customer_id', 'Customer') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>{{ type() === 'expense' ? 'Paid to' : 'Payer' }} (optional)</mat-label>
            <input matInput formControlName="payee" />
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>Notes</mat-label>
            <textarea matInput rows="2" formControlName="notes"></textarea>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : data ? 'Save changes' : 'Record' }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .type { margin: 4px 0 18px; }
    .type.income { --mat-button-toggle-selected-state-background-color: var(--mb-income-soft); --mat-button-toggle-selected-state-text-color: var(--mb-income); }
    .type.expense { --mat-button-toggle-selected-state-background-color: var(--mb-expense-soft); --mat-button-toggle-selected-state-text-color: var(--mb-expense); }
    .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 8px; }
  `,
})
export class TransactionDialog {
  protected readonly data = inject<Transaction | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<TransactionDialog>);
  private readonly api = resourceApi<Transaction>('transactions');
  protected readonly options = inject(OptionsService).options;
  protected readonly currencySymbol = inject(AppSettingsService).currencySymbol;
  protected readonly saving = signal(false);
  protected readonly today = new Date();

  protected readonly form = inject(FormBuilder).group({
    type: [(this.data?.type ?? 'income') as TransactionType, Validators.required],
    amount: [this.data ? Number(this.data.amount) : (null as number | null), [Validators.required, Validators.min(0.01)]],
    transaction_date: [this.data ? fromIsoDate(this.data.transaction_date) : new Date(), Validators.required],
    category_id: [this.data?.category_id ?? (null as number | null), Validators.required],
    payment_method: [this.data?.payment_method ?? 'bank_transfer', Validators.required],
    description: [this.data?.description ?? '', [Validators.required, Validators.maxLength(500)]],
    customer_id: [this.data?.customer_id ?? (null as number | null)],
    payee: [this.data?.payee ?? ''],
    notes: [this.data?.notes ?? ''],
  });

  protected readonly type = toSignal(this.form.controls.type.valueChanges, { initialValue: this.form.controls.type.value });

  private readonly categoryList = httpResource<Paginated<FinancialCategory>>(() => ({
    url: `${API}/financial-categories`,
    params: { per_page: 100, sort: 'name' },
  }));
  /** Active categories of the selected type, plus the current one when editing (it may be inactive now). */
  protected readonly categories = computed(() =>
    (this.categoryList.hasValue() ? this.categoryList.value().data : []).filter(
      (c) => c.type === this.type() && (c.is_active || c.id === this.data?.category_id),
    ),
  );

  protected readonly customerSearch = new FormControl<string | CustomerRef>(this.data?.customer ?? '');
  private readonly customerTerm = toSignal(
    this.customerSearch.valueChanges.pipe(
      startWith(''),
      debounceTime(250),
      map((v) => (typeof v === 'string' ? v : '')),
    ),
    { initialValue: '' },
  );
  private readonly customers = httpResource<Paginated<Customer>>(() => ({
    url: `${API}/customers`,
    params: { per_page: 8, sort: 'name', ...(this.customerTerm() ? { 'filter[search]': this.customerTerm() } : {}) },
  }));
  protected readonly customerOptions = computed(() => (this.customers.hasValue() ? this.customers.value().data : []));

  constructor() {
    // Switching between income and expense invalidates the chosen category.
    this.form.controls.type.valueChanges.subscribe(() => this.form.controls.category_id.setValue(null));
    // Clearing the search box clears the customer.
    this.customerSearch.valueChanges.subscribe((v) => {
      if (v === '' || v === null) this.form.controls.customer_id.setValue(null);
    });
  }

  protected customerLabel = (c: CustomerRef | string | null): string => (c && typeof c === 'object' ? c.display_name : (c ?? ''));

  protected pickCustomer(customer: CustomerRef): void {
    this.form.controls.customer_id.setValue(customer.id);
  }

  protected err(name: keyof typeof this.form.controls, label: string): string {
    return fieldError(this.form.controls[name], label);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const payload = cleanPayload({ ...v, amount: Number(v.amount).toFixed(2), transaction_date: toIsoDate(v.transaction_date) });
    this.saving.set(true);
    (this.data ? this.api.update(this.data.id, payload) : this.api.create(payload)).subscribe({
      next: (t) => this.ref.close(t),
      error: (e) => {
        this.saving.set(false);
        applyServerErrors(this.form, e);
      },
    });
  }
}
