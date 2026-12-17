import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { FinancialCategory, Paginated, TransactionType } from '@core/models/api';
import { ConfirmService } from '@core/services/confirm.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { StatusChip } from '@shared/components/status-chip';
import { CanDirective } from '@shared/directives/can.directive';
import { NumberPipe } from '@shared/pipes/format.pipes';
import { applyServerErrors, cleanPayload, fieldError } from '@shared/utils/forms';
import { resourceApi } from '@shared/utils/resource-api';

const SWATCHES = ['#2563EB', '#059669', '#7C3AED', '#0891B2', '#D97706', '#DC2626', '#EA580C', '#DB2777', '#64748B', '#94A3B8'];

@Component({
  selector: 'app-category-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatButtonToggleModule, MatSlideToggleModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data ? 'Edit category' : 'New category' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <mat-button-toggle-group formControlName="type" class="type" hideSingleSelectionIndicator aria-label="Type">
          <mat-button-toggle value="income">Income</mat-button-toggle>
          <mat-button-toggle value="expense">Expense</mat-button-toggle>
        </mat-button-toggle-group>
        @if (form.controls.type.errors?.['server']) {
          <p class="type-error">{{ form.controls.type.errors?.['server'] }}</p>
        }
        <mat-form-field>
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" />
          <mat-error>{{ err('name', 'Name') }}</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Description</mat-label>
          <textarea matInput rows="2" formControlName="description"></textarea>
        </mat-form-field>
        <div class="swatches" role="radiogroup" aria-label="Colour">
          @for (c of swatches; track c) {
            <button type="button" class="swatch" [style.background]="c" [class.selected]="form.controls.color.value === c"
              (click)="form.controls.color.setValue(c)" [attr.aria-label]="c" [attr.aria-checked]="form.controls.color.value === c" role="radio"></button>
          }
        </div>
        <mat-slide-toggle formControlName="is_active">Available for new transactions</mat-slide-toggle>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save' }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .type { margin: 4px 0 18px; }
    .type-error { color: var(--mb-expense); font-size: 12.5px; margin: -10px 0 12px; }
    .swatches { display: flex; gap: 8px; margin: 0 0 18px; flex-wrap: wrap; }
    .swatch { width: 26px; height: 26px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; outline-offset: 2px; }
    .swatch.selected { box-shadow: 0 0 0 2px var(--mb-surface), 0 0 0 4px var(--mb-text); }
  `,
})
export class CategoryDialog {
  protected readonly data = inject<FinancialCategory | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<CategoryDialog>);
  private readonly api = resourceApi<FinancialCategory>('financial-categories');
  protected readonly swatches = SWATCHES;
  protected readonly saving = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    type: [(this.data?.type ?? 'expense') as TransactionType, Validators.required],
    name: [this.data?.name ?? '', [Validators.required, Validators.maxLength(100)]],
    description: [this.data?.description ?? ''],
    color: [this.data?.color ?? SWATCHES[0]],
    is_active: [this.data?.is_active ?? true],
  });

  protected err(name: keyof typeof this.form.controls, label: string): string {
    return fieldError(this.form.controls[name], label);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    const payload = cleanPayload(this.form.getRawValue());
    (this.data ? this.api.update(this.data.id, payload) : this.api.create(payload)).subscribe({
      next: (c) => this.ref.close(c),
      error: (e) => {
        this.saving.set(false);
        applyServerErrors(this.form, e);
      },
    });
  }
}

@Component({
  selector: 'app-category-list',
  imports: [RouterLink, MatTableModule, MatButtonModule, MatButtonToggleModule, MatIconModule, PageHeader, EmptyState, ErrorState, TableSkeleton, StatusChip, CanDirective, NumberPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Financial categories" subtitle="Group income and expenses for reporting. Categories in use can be deactivated but not deleted."
        [crumbs]="[{ label: 'Finance', link: '/finance/overview' }, { label: 'Categories' }]">
        <button mat-flat-button *appCan="'finance.categories.manage'" (click)="edit(null)"><mat-icon svgIcon="add" /> New category</button>
      </app-page-header>

      <div class="card table-card">
        <div class="list-toolbar">
          <mat-button-toggle-group [value]="type()" (change)="type.set($event.value)" hideSingleSelectionIndicator>
            <mat-button-toggle value="">All</mat-button-toggle>
            <mat-button-toggle value="income">Income</mat-button-toggle>
            <mat-button-toggle value="expense">Expense</mat-button-toggle>
          </mat-button-toggle-group>
        </div>
        @if (list.error()) {
          <app-error-state [error]="list.error()" (retry)="list.reload()" />
        } @else if (!list.hasValue()) {
          <app-table-skeleton [rows]="6" />
        } @else if (rows().length === 0) {
          <app-empty-state icon="sell" title="No categories" />
        } @else {
          <div class="table-scroll">
            <table mat-table [dataSource]="rows()">
              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef>Category</th>
                <td mat-cell *matCellDef="let c">
                  <div class="person">
                    <span class="swatch" [style.background]="c.color"></span>
                    <div class="stack-tight">
                      <span class="cell-primary">{{ c.name }}</span>
                      <span class="cell-secondary">{{ c.description || '—' }}</span>
                    </div>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="type">
                <th mat-header-cell *matHeaderCellDef>Type</th>
                <td mat-cell *matCellDef="let c"><app-status-chip [value]="c.type" /></td>
              </ng-container>
              <ng-container matColumnDef="status">
                <th mat-header-cell *matHeaderCellDef>Status</th>
                <td mat-cell *matCellDef="let c"><app-status-chip [value]="c.is_active ? 'active' : 'inactive'" /></td>
              </ng-container>
              <ng-container matColumnDef="transactions">
                <th mat-header-cell *matHeaderCellDef class="num">Transactions</th>
                <td mat-cell *matCellDef="let c" class="num">
                  <a [routerLink]="['/finance/transactions']" [queryParams]="{ category_id: c.id }">{{ c.transactions_count | num }}</a>
                </td>
              </ng-container>
              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef></th>
                <td mat-cell *matCellDef="let c" class="actions">
                  @if (canManage) {
                    <button mat-icon-button (click)="edit(c)" aria-label="Edit"><mat-icon svgIcon="edit" /></button>
                    <button mat-icon-button (click)="remove(c)" aria-label="Delete" [disabled]="c.transactions_count > 0"
                      [title]="c.transactions_count > 0 ? 'In use: deactivate it instead' : 'Delete'"><mat-icon svgIcon="delete" /></button>
                  }
                </td>
              </ng-container>
              <tr mat-header-row *matHeaderRowDef="columns"></tr>
              <tr mat-row *matRowDef="let c; columns: columns"></tr>
            </table>
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    .swatch { width: 12px; height: 12px; border-radius: 4px; flex: none; }
    .actions { width: 100px; text-align: right; white-space: nowrap; }
  `,
})
export class CategoryList {
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly api = resourceApi<FinancialCategory>('financial-categories');
  protected readonly canManage = inject(AuthService).can('finance.categories.manage');
  protected readonly columns = ['name', 'type', 'status', 'transactions', 'actions'];
  protected readonly type = signal('');

  protected readonly list = httpResource<Paginated<FinancialCategory>>(() => ({
    url: this.api.url,
    params: { per_page: 100, sort: 'type,name', ...(this.type() ? { 'filter[type]': this.type() } : {}) },
  }));
  protected readonly rows = computed(() => (this.list.hasValue() ? this.list.value().data : []));

  protected edit(category: FinancialCategory | null): void {
    this.dialog
      .open(CategoryDialog, { data: category, width: '480px' })
      .afterClosed()
      .subscribe((saved?: FinancialCategory) => {
        if (!saved) return;
        this.toast.success(category ? 'Category updated.' : `${saved.name} was created.`);
        this.list.reload();
      });
  }

  protected remove(category: FinancialCategory): void {
    this.confirm
      .ask({ title: `Delete ${category.name}?`, message: 'This category has no transactions and can be removed.', confirmText: 'Delete', destructive: true })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.remove(category.id).subscribe(() => {
          this.toast.success(`${category.name} was deleted.`);
          this.list.reload();
        });
      });
  }
}
