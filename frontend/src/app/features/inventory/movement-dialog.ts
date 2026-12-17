import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { API, toApiError } from '@core/http/api';
import { Product, StockMovement, StockMovementType } from '@core/models/api';
import { AppSettingsService } from '@core/services/app-settings.service';
import { NumberPipe } from '@shared/pipes/format.pipes';
import { applyServerErrors, cleanPayload, fieldError } from '@shared/utils/forms';

interface MovementKind {
  value: StockMovementType;
  label: string;
  icon: string;
  help: string;
  /** +1 adds stock, -1 removes it, 0 = signed adjustment. */
  sign: 1 | -1 | 0;
}

const KINDS: MovementKind[] = [
  { value: 'purchase', label: 'Purchase', icon: 'add_shopping_cart', help: 'Stock received from a supplier. Updates the average cost.', sign: 1 },
  { value: 'sale', label: 'Sale', icon: 'shopping_bag', help: 'Stock sent to a customer.', sign: -1 },
  { value: 'return', label: 'Customer return', icon: 'assignment_return', help: 'Goods returned by a customer, back into stock.', sign: 1 },
  { value: 'damage', label: 'Damage / loss', icon: 'broken_image', help: 'Written off: damaged, expired or lost.', sign: -1 },
  { value: 'adjustment', label: 'Count adjustment', icon: 'tune', help: 'Correct the count after a stocktake (+ or −). A reason is required.', sign: 0 },
];

/** Record a stock movement for one product. The server keeps the ledger and the average cost. */
@Component({
  selector: 'app-movement-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, NumberPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Record stock movement</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <p class="product"><strong>{{ product.name }}</strong> <span class="mono subtle">{{ product.sku }}</span>
          · {{ product.quantity_on_hand | num }} {{ product.unit }} on hand</p>

        <div class="kinds" role="radiogroup" aria-label="Movement type">
          @for (k of kinds; track k.value) {
            <button type="button" role="radio" class="kind" [class.selected]="type() === k.value" [attr.aria-checked]="type() === k.value"
              (click)="form.controls.type.setValue(k.value)">
              <mat-icon [svgIcon]="k.icon" />
              <span>{{ k.label }}</span>
            </button>
          }
        </div>
        <p class="help">{{ kind().help }}</p>

        @if (error()) {
          <div class="banner" role="alert"><mat-icon svgIcon="error" />{{ error() }}</div>
        }

        <div class="form-grid">
          <mat-form-field>
            <mat-label>{{ kind().sign === 0 ? 'Change (+ / −)' : 'Quantity' }}</mat-label>
            <input matInput type="number" step="1" formControlName="quantity" class="tabular" />
            <span matTextSuffix>{{ product.unit }}</span>
            <mat-error>{{ err('quantity', 'Quantity') }}</mat-error>
          </mat-form-field>
          @if (type() === 'purchase') {
            <mat-form-field>
              <mat-label>Unit cost</mat-label>
              <span matTextPrefix>{{ currencySymbol() }}&nbsp;</span>
              <input matInput type="number" min="0" step="0.01" formControlName="unit_cost" />
              <mat-error>{{ err('unit_cost', 'Unit cost') }}</mat-error>
            </mat-form-field>
          } @else {
            <mat-form-field>
              <mat-label>Reference</mat-label>
              <input matInput formControlName="reference" placeholder="Order or document number" />
            </mat-form-field>
          }
          @if (type() === 'purchase') {
            <mat-form-field class="full">
              <mat-label>Reference</mat-label>
              <input matInput formControlName="reference" placeholder="Supplier invoice or PO number" />
            </mat-form-field>
          }
          <mat-form-field class="full">
            <mat-label>{{ type() === 'adjustment' ? 'Reason' : 'Notes (optional)' }}</mat-label>
            <textarea matInput rows="2" formControlName="notes"></textarea>
            <mat-error>{{ err('notes', 'Reason') }}</mat-error>
          </mat-form-field>
        </div>

        <div class="preview">
          <span>Stock after this movement</span>
          <strong class="tabular" [class.expense]="after() < 0">{{ after() | num }} {{ product.unit }}</strong>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving() || after() < 0">{{ saving() ? 'Saving…' : 'Record movement' }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    // icons: add_shopping_cart shopping_bag assignment_return broken_image tune
    .product { margin: 0 0 14px; color: var(--mb-text-2); }
    .product strong { color: var(--mb-text); }
    .kinds { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
    @media (max-width: 600px) { .kinds { grid-template-columns: repeat(2, 1fr); } }
    .kind { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 12px 6px; border: 1px solid var(--mb-border-strong);
      border-radius: 10px; background: var(--mb-surface); color: var(--mb-text-2); font: inherit; font-size: 12.5px; cursor: pointer; text-align: center; }
    .kind:hover { border-color: var(--mb-brand); }
    .kind.selected { border-color: var(--mb-brand); background: var(--mb-brand-soft); color: var(--mb-brand); font-weight: 600; }
    .kind mat-icon { width: 22px; height: 22px; }
    .help { margin: 10px 0 18px; font-size: 13px; color: var(--mb-text-3); min-height: 20px; }
    .preview { display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; border-radius: 10px; background: var(--mb-surface-2);
      border: 1px solid var(--mb-border); }
    .preview span { color: var(--mb-text-2); font-size: 13px; }
    .preview strong { font-size: 17px; }
    .banner { display: flex; gap: 10px; padding: 10px 12px; border-radius: 8px; margin-bottom: 14px; background: var(--mb-expense-soft);
      color: var(--mb-expense); font-size: 13.5px; }
    .banner mat-icon { width: 20px; height: 20px; flex: none; }
  `,
})
export class MovementDialog {
  protected readonly product = inject<Product>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<MovementDialog>);
  private readonly http = inject(HttpClient);
  protected readonly currencySymbol = inject(AppSettingsService).currencySymbol;
  protected readonly kinds = KINDS;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(FormBuilder).group({
    type: ['purchase' as StockMovementType, Validators.required],
    quantity: [null as number | null, Validators.required],
    unit_cost: [Number(this.product.cost_price) || (null as number | null)],
    reference: [''],
    notes: [''],
  });

  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly type = computed(() => this.values().type ?? 'purchase');
  protected readonly kind = computed(() => KINDS.find((k) => k.value === this.type())!);
  protected readonly after = computed(() => {
    const qty = Math.trunc(Number(this.values().quantity) || 0);
    const sign = this.kind().sign;
    return this.product.quantity_on_hand + (sign === 0 ? qty : sign * Math.abs(qty));
  });

  protected err(name: keyof typeof this.form.controls, label: string): string {
    return fieldError(this.form.controls[name], label);
  }

  protected save(): void {
    const v = this.form.getRawValue();
    if (v.type === 'adjustment' && !v.notes?.trim()) {
      this.form.controls.notes.setErrors({ server: 'Explain why the count is being adjusted.' });
      this.form.controls.notes.markAsTouched();
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const quantity = v.type === 'adjustment' ? Math.trunc(Number(v.quantity)) : Math.abs(Math.trunc(Number(v.quantity)));
    const payload = cleanPayload({
      type: v.type,
      quantity,
      unit_cost: v.type === 'purchase' ? v.unit_cost : null,
      reference: v.reference,
      notes: v.notes,
    });

    this.saving.set(true);
    this.error.set(null);
    this.http.post<{ movement: StockMovement; product: Product }>(`${API}/products/${this.product.id}/movements`, payload).subscribe({
      next: (result) => this.ref.close(result),
      error: (e) => {
        this.saving.set(false);
        const apiError = toApiError(e);
        if (apiError.code === 'INSUFFICIENT_STOCK') {
          this.error.set(apiError.message);
          return;
        }
        const unmatched = applyServerErrors(this.form, e);
        if (unmatched.length) this.error.set(unmatched[0]);
      },
    });
  }
}
