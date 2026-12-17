import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Customer } from '@core/models/api';
import { OptionsService } from '@core/services/options.service';
import { applyServerErrors, cleanPayload, fieldError } from '@shared/utils/forms';
import { resourceApi } from '@shared/utils/resource-api';

@Component({
  selector: 'app-customer-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule, MatButtonToggleModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data ? 'Edit customer' : 'New customer' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <mat-button-toggle-group formControlName="type" class="type" hideSingleSelectionIndicator aria-label="Customer type">
          <mat-button-toggle value="company">Company</mat-button-toggle>
          <mat-button-toggle value="individual">Individual</mat-button-toggle>
        </mat-button-toggle-group>

        <div class="form-grid">
          @if (type() === 'company') {
            <mat-form-field>
              <mat-label>Company name</mat-label>
              <input matInput formControlName="company_name" />
              <mat-error>{{ err('company_name', 'Company name') }}</mat-error>
            </mat-form-field>
          }
          <mat-form-field [class.full]="type() !== 'company'">
            <mat-label>{{ type() === 'company' ? 'Contact person' : 'Full name' }}</mat-label>
            <input matInput formControlName="name" />
            <mat-error>{{ err('name', 'Name') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Email</mat-label>
            <input matInput type="email" formControlName="email" />
            <mat-error>{{ err('email', 'Email') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Phone</mat-label>
            <input matInput formControlName="phone" />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Status</mat-label>
            <mat-select formControlName="status">
              @for (o of options()?.customer_statuses; track o.value) {
                <mat-option [value]="o.value">{{ o.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Tax number</mat-label>
            <input matInput formControlName="tax_number" />
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>Website</mat-label>
            <input matInput formControlName="website" placeholder="https://" />
            <mat-error>{{ err('website', 'Website') }}</mat-error>
          </mat-form-field>

          <div class="form-section-title">Address</div>
          <mat-form-field class="full">
            <mat-label>Address line 1</mat-label>
            <input matInput formControlName="address_line1" />
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>Address line 2</mat-label>
            <input matInput formControlName="address_line2" />
          </mat-form-field>
          <mat-form-field>
            <mat-label>City</mat-label>
            <input matInput formControlName="city" />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Region / state</mat-label>
            <input matInput formControlName="region" />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Postal code</mat-label>
            <input matInput formControlName="postal_code" />
          </mat-form-field>
          <mat-form-field>
            <mat-label>Country code</mat-label>
            <input matInput formControlName="country" maxlength="2" placeholder="US" />
            <mat-error>{{ err('country', 'Country') }}</mat-error>
          </mat-form-field>
          <mat-form-field class="full">
            <mat-label>Notes</mat-label>
            <textarea matInput rows="2" formControlName="notes"></textarea>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : data ? 'Save changes' : 'Create customer' }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `.type { margin: 4px 0 18px; }`,
})
export class CustomerDialog {
  protected readonly data = inject<Customer | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<CustomerDialog>);
  private readonly api = resourceApi<Customer>('customers');
  protected readonly options = inject(OptionsService).options;
  protected readonly saving = signal(false);

  protected readonly form = inject(FormBuilder).group({
    type: [this.data?.type ?? 'company', Validators.required],
    name: [this.data?.name ?? '', [Validators.required, Validators.maxLength(150)]],
    company_name: [this.data?.company_name ?? ''],
    email: [this.data?.email ?? '', Validators.email],
    phone: [this.data?.phone ?? ''],
    status: [this.data?.status ?? 'active', Validators.required],
    tax_number: [this.data?.tax_number ?? ''],
    website: [this.data?.website ?? ''],
    address_line1: [this.data?.address_line1 ?? ''],
    address_line2: [this.data?.address_line2 ?? ''],
    city: [this.data?.city ?? ''],
    region: [this.data?.region ?? ''],
    postal_code: [this.data?.postal_code ?? ''],
    country: [this.data?.country ?? ''],
    notes: [this.data?.notes ?? ''],
  });

  protected readonly type = toSignal(this.form.controls.type.valueChanges, { initialValue: this.form.controls.type.value });

  protected err(name: keyof typeof this.form.controls, label: string): string {
    return fieldError(this.form.controls[name], label);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const payload = cleanPayload({
      ...v,
      company_name: v.type === 'company' ? v.company_name : null,
      country: v.country?.toUpperCase(),
    });
    this.saving.set(true);
    (this.data ? this.api.update(this.data.id, payload) : this.api.create(payload)).subscribe({
      next: (customer) => this.ref.close(customer),
      error: (e) => {
        this.saving.set(false);
        applyServerErrors(this.form, e);
      },
    });
  }
}
