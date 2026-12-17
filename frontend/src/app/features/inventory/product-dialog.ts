import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { API } from '@core/http/api';
import { Paginated, Product, ProductCategory } from '@core/models/api';
import { AppSettingsService } from '@core/services/app-settings.service';
import { applyServerErrors, cleanPayload, fieldError } from '@shared/utils/forms';
import { resourceApi } from '@shared/utils/resource-api';

/**
 * Create or edit a product. Cost and opening stock are only set on creation: after that,
 * stock and the weighted average cost change through stock movements only.
 */
@Component({
  selector: 'app-product-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatSlideToggleModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data ? 'Edit product' : 'New product' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <div class="form-grid">
          <mat-form-field>
            <mat-label>SKU</mat-label>
            <input matInput formControlName="sku" class="mono" placeholder="e.g. ACC-1001" />
            <mat-hint>Capital letters, digits and dashes.</mat-hint>
            <mat-error>{{ err('sku', 'SKU') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Category</mat-label>
            <mat-select formControlName="category_id">
              @for (c of categories(); track c.id) {
                <mat-option [value]="c.id">{{ c.name }}</mat-option>
              }
            </mat-select>
            <mat-error>{{ err('category_id', 'Category') }}</mat-error>
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>Name</mat-label>
            <input matInput formControlName="name" />
            <mat-error>{{ err('name', 'Name') }}</mat-error>
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>Description</mat-label>
            <textarea matInput rows="2" formControlName="description"></textarea>
          </mat-form-field>

          <div class="form-section-title">Pricing & stock</div>
          @if (!data) {
            <mat-form-field>
              <mat-label>Unit cost</mat-label>
              <span matTextPrefix>{{ currencySymbol() }}&nbsp;</span>
              <input matInput type="number" min="0" step="0.01" formControlName="cost_price" />
              <mat-error>{{ err('cost_price', 'Unit cost') }}</mat-error>
            </mat-form-field>
          } @else {
            <div class="readonly">
              <span>Average unit cost</span>
              <strong class="tabular">{{ currencySymbol() }} {{ data.cost_price }}</strong>
              <small>Changes with purchases (weighted average).</small>
            </div>
          }
          <mat-form-field>
            <mat-label>Selling price</mat-label>
            <span matTextPrefix>{{ currencySymbol() }}&nbsp;</span>
            <input matInput type="number" min="0" step="0.01" formControlName="selling_price" />
            <mat-error>{{ err('selling_price', 'Selling price') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Unit</mat-label>
            <input matInput formControlName="unit" placeholder="pcs, box, pack…" />
            <mat-error>{{ err('unit', 'Unit') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Reorder level</mat-label>
            <input matInput type="number" min="0" step="1" formControlName="reorder_level" />
            <mat-hint>Flagged as low stock at or below this quantity.</mat-hint>
            <mat-error>{{ err('reorder_level', 'Reorder level') }}</mat-error>
          </mat-form-field>
          @if (!data) {
            <mat-form-field>
              <mat-label>Opening quantity</mat-label>
              <input matInput type="number" min="0" step="1" formControlName="opening_quantity" />
              <mat-hint>Recorded as an opening stock movement.</mat-hint>
              <mat-error>{{ err('opening_quantity', 'Opening quantity') }}</mat-error>
            </mat-form-field>
          }
          @if (margin() !== null) {
            <div class="readonly">
              <span>Gross margin</span>
              <strong class="tabular" [class.expense]="+margin()! < 0">{{ margin() }}%</strong>
            </div>
          }
          <mat-slide-toggle class="full" formControlName="is_active">Active (available for sale)</mat-slide-toggle>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save' }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .readonly { display: flex; flex-direction: column; justify-content: center; padding: 0 4px 18px; }
    .readonly span { font-size: 12px; color: var(--mb-text-3); }
    .readonly strong { font-size: 16px; }
    .readonly small { color: var(--mb-text-3); font-size: 11.5px; }
  `,
})
export class ProductDialog {
  protected readonly data = inject<Product | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ProductDialog>);
  private readonly api = resourceApi<Product>('products');
  protected readonly currencySymbol = inject(AppSettingsService).currencySymbol;
  protected readonly saving = signal(false);

  private readonly categoryList = httpResource<Paginated<ProductCategory>>(() => ({ url: `${API}/product-categories`, params: { per_page: 100 } }));
  protected readonly categories = computed(() => (this.categoryList.hasValue() ? this.categoryList.value().data : []));

  protected readonly form = inject(FormBuilder).group({
    sku: [this.data?.sku ?? '', [Validators.required, Validators.maxLength(40), Validators.pattern(/^[A-Za-z0-9][A-Za-z0-9-]*$/)]],
    category_id: [this.data?.category_id ?? (null as number | null), Validators.required],
    name: [this.data?.name ?? '', [Validators.required, Validators.maxLength(150)]],
    description: [this.data?.description ?? ''],
    cost_price: [null as number | null, this.data ? [] : [Validators.required, Validators.min(0)]],
    selling_price: [this.data ? Number(this.data.selling_price) : (null as number | null), [Validators.required, Validators.min(0)]],
    unit: [this.data?.unit ?? 'pcs', Validators.required],
    reorder_level: [this.data?.reorder_level ?? 10, [Validators.required, Validators.min(0)]],
    opening_quantity: [0 as number | null, [Validators.min(0)]],
    is_active: [this.data?.is_active ?? true],
  });

  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly margin = computed(() => {
    const v = this.values();
    const price = Number(v.selling_price);
    const cost = this.data ? Number(this.data.cost_price) : Number(v.cost_price);
    if (!price || Number.isNaN(cost)) return null;
    return (((price - cost) / price) * 100).toFixed(1);
  });

  protected err(name: keyof typeof this.form.controls, label: string): string {
    return fieldError(this.form.controls[name], label);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { cost_price, opening_quantity, ...rest } = this.form.getRawValue();
    const payload = cleanPayload({
      ...rest,
      sku: rest.sku?.toUpperCase(),
      ...(this.data ? {} : { cost_price, opening_quantity: opening_quantity ?? 0 }),
    });
    this.saving.set(true);
    (this.data ? this.api.update(this.data.id, payload) : this.api.create(payload)).subscribe({
      next: (p) => this.ref.close(p),
      error: (e) => {
        this.saving.set(false);
        applyServerErrors(this.form, e);
      },
    });
  }
}
