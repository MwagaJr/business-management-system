import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { Paginated, ProductCategory } from '@core/models/api';
import { ConfirmService } from '@core/services/confirm.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { EmptyState, ErrorState, TableSkeleton } from '@shared/components/states';
import { CanDirective } from '@shared/directives/can.directive';
import { applyServerErrors, cleanPayload, fieldError } from '@shared/utils/forms';
import { resourceApi } from '@shared/utils/resource-api';

@Component({
  selector: 'app-product-category-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data ? 'Edit category' : 'New product category' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        <mat-form-field>
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" />
          <mat-error>{{ err('name', 'Name') }}</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Description</mat-label>
          <textarea matInput rows="3" formControlName="description"></textarea>
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save' }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class ProductCategoryDialog {
  protected readonly data = inject<ProductCategory | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ProductCategoryDialog>);
  private readonly api = resourceApi<ProductCategory>('product-categories');
  protected readonly saving = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: [this.data?.name ?? '', [Validators.required, Validators.maxLength(100)]],
    description: [this.data?.description ?? ''],
  });

  protected err(name: 'name', label: string): string {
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
  selector: 'app-product-category-list',
  imports: [RouterLink, MatTableModule, MatButtonModule, MatIconModule, PageHeader, EmptyState, ErrorState, TableSkeleton, CanDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-page-header title="Product categories" subtitle="Group products for browsing, valuation and reporting."
        [crumbs]="[{ label: 'Inventory', link: '/inventory/products' }, { label: 'Categories' }]">
        <button mat-flat-button *appCan="'products.update'" (click)="edit(null)"><mat-icon svgIcon="add" /> New category</button>
      </app-page-header>

      <div class="card table-card">
        @if (list.error()) {
          <app-error-state [error]="list.error()" (retry)="list.reload()" />
        } @else if (!list.hasValue()) {
          <app-table-skeleton [rows]="6" />
        } @else if (rows().length === 0) {
          <app-empty-state icon="category" title="No categories yet" />
        } @else {
          <div class="table-scroll">
            <table mat-table [dataSource]="rows()">
              <ng-container matColumnDef="name">
                <th mat-header-cell *matHeaderCellDef>Category</th>
                <td mat-cell *matCellDef="let c">
                  <div class="stack-tight">
                    <span class="cell-primary">{{ c.name }}</span>
                    <span class="cell-secondary">{{ c.description || '—' }}</span>
                  </div>
                </td>
              </ng-container>
              <ng-container matColumnDef="products">
                <th mat-header-cell *matHeaderCellDef class="num">Products</th>
                <td mat-cell *matCellDef="let c" class="num">
                  <a [routerLink]="['/inventory/products']" [queryParams]="{ category_id: c.id }">{{ c.products_count }}</a>
                </td>
              </ng-container>
              <ng-container matColumnDef="actions">
                <th mat-header-cell *matHeaderCellDef></th>
                <td mat-cell *matCellDef="let c" class="actions">
                  @if (canManage) {
                    <button mat-icon-button (click)="edit(c)" aria-label="Edit"><mat-icon svgIcon="edit" /></button>
                    <button mat-icon-button (click)="remove(c)" aria-label="Delete" [disabled]="c.products_count > 0"
                      [title]="c.products_count > 0 ? 'Move or delete its products first' : 'Delete'"><mat-icon svgIcon="delete" /></button>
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
  styles: `.actions { width: 100px; text-align: right; white-space: nowrap; }`,
})
export class ProductCategoryList {
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly api = resourceApi<ProductCategory>('product-categories');
  protected readonly canManage = inject(AuthService).can('products.update');
  protected readonly columns = ['name', 'products', 'actions'];

  protected readonly list = httpResource<Paginated<ProductCategory>>(() => ({ url: this.api.url, params: { per_page: 100 } }));
  protected readonly rows = computed(() => (this.list.hasValue() ? this.list.value().data : []));

  protected edit(category: ProductCategory | null): void {
    this.dialog
      .open(ProductCategoryDialog, { data: category, width: '480px' })
      .afterClosed()
      .subscribe((saved?: ProductCategory) => {
        if (!saved) return;
        this.toast.success(category ? 'Category updated.' : `${saved.name} was created.`);
        this.list.reload();
      });
  }

  protected remove(category: ProductCategory): void {
    this.confirm
      .ask({ title: `Delete ${category.name}?`, message: 'This category has no products and can be removed.', confirmText: 'Delete', destructive: true })
      .subscribe((ok) => {
        if (!ok) return;
        this.api.remove(category.id).subscribe(() => {
          this.toast.success(`${category.name} was deleted.`);
          this.list.reload();
        });
      });
  }
}
