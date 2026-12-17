import { HttpContext, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { AuthService, SUPER_ADMIN } from '@core/auth/auth.service';
import { API, SILENT_ERRORS } from '@core/http/api';
import { DataList, Role, User } from '@core/models/api';
import { applyServerErrors, cleanPayload, fieldError, passwordsMatch } from '@shared/utils/forms';
import { resourceApi } from '@shared/utils/resource-api';

/** Built-in roles, used when the role list cannot be loaded (the user lacks roles.manage). */
const SYSTEM_ROLES = ['Super Admin', 'Administrator', 'Finance Manager', 'HR Manager', 'Sales Manager', 'Inventory Manager', 'Viewer'];

@Component({
  selector: 'app-user-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatCheckboxModule, MatSlideToggleModule, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data ? 'Edit ' + data.name : 'Invite a user' }}</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <mat-dialog-content>
        @if (error()) {
          <div class="banner" role="alert"><mat-icon svgIcon="error" />{{ error() }}</div>
        }
        <div class="form-grid">
          <mat-form-field>
            <mat-label>Full name</mat-label>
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
          <div></div>
          <mat-form-field>
            <mat-label>{{ data ? 'New password (optional)' : 'Password' }}</mat-label>
            <input matInput type="password" formControlName="password" autocomplete="new-password" />
            <mat-hint>8+ characters, mixed case and a number.</mat-hint>
            <mat-error>{{ err('password', 'Password') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Confirm password</mat-label>
            <input matInput type="password" formControlName="password_confirmation" autocomplete="new-password" />
            <mat-error>{{ err('password_confirmation', 'Confirmation') }}</mat-error>
          </mat-form-field>

          <div class="form-section-title">Roles</div>
          <div class="full roles">
            @for (role of roleNames(); track role) {
              <mat-checkbox [checked]="selected().includes(role)" (change)="toggle(role, $event.checked)"
                [disabled]="(role === superAdmin && !isSuperAdmin()) || isSelf">
                {{ role }}
              </mat-checkbox>
            }
          </div>
          @if (form.controls.roles.touched && form.controls.roles.invalid) {
            <p class="full role-error">{{ err('roles', 'At least one role') }}</p>
          }
          @if (isSelf) {
            <p class="full subtle small">You cannot change your own roles.</p>
          }
          <mat-slide-toggle class="full" formControlName="is_active">Account active</mat-slide-toggle>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving()">{{ saving() ? 'Saving…' : data ? 'Save changes' : 'Create user' }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .roles { display: grid; grid-template-columns: repeat(2, 1fr); gap: 2px 12px; margin-bottom: 8px; }
    .role-error { color: var(--mb-expense); font-size: 12.5px; margin: 0 0 8px; }
    .banner { display: flex; gap: 10px; padding: 10px 12px; border-radius: 8px; margin-bottom: 14px; background: var(--mb-expense-soft);
      color: var(--mb-expense); font-size: 13.5px; }
    .banner mat-icon { width: 20px; height: 20px; flex: none; }
  `,
})
export class UserDialog {
  protected readonly data = inject<User | null>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<UserDialog>);
  private readonly auth = inject(AuthService);
  private readonly api = resourceApi<User>('users');
  protected readonly superAdmin = SUPER_ADMIN;
  protected readonly isSuperAdmin = this.auth.isSuperAdmin;
  protected readonly isSelf = this.data?.id === this.auth.user()?.id;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  private readonly roles = httpResource<DataList<Role>>(() => ({
    url: `${API}/roles`,
    context: new HttpContext().set(SILENT_ERRORS, true),
  }));
  protected readonly roleNames = computed(() => (this.roles.hasValue() ? this.roles.value().data.map((r) => r.name) : SYSTEM_ROLES));

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      name: [this.data?.name ?? '', [Validators.required, Validators.maxLength(120)]],
      email: [this.data?.email ?? '', [Validators.required, Validators.email]],
      phone: [this.data?.phone ?? ''],
      password: ['', this.data ? [Validators.minLength(8)] : [Validators.required, Validators.minLength(8)]],
      password_confirmation: [''],
      roles: [this.data?.roles ?? ['Viewer'], Validators.required],
      is_active: [this.data?.is_active ?? true],
    },
    { validators: passwordsMatch },
  );

  protected readonly selected = signal<string[]>(this.form.controls.roles.value);

  constructor() {
    if (this.isSelf) this.form.controls.is_active.disable();
  }

  protected toggle(role: string, checked: boolean): void {
    const next = checked ? [...this.selected(), role] : this.selected().filter((r) => r !== role);
    this.selected.set(next);
    this.form.controls.roles.setValue(next.length ? next : (null as unknown as string[]));
    this.form.controls.roles.markAsTouched();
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
    const payload = cleanPayload({
      ...v,
      password: v.password || null,
      password_confirmation: v.password ? v.password_confirmation : null,
    });
    this.saving.set(true);
    this.error.set(null);
    (this.data ? this.api.update(this.data.id, payload) : this.api.create(payload)).subscribe({
      next: (user) => this.ref.close(user),
      error: (e) => {
        this.saving.set(false);
        const unmatched = applyServerErrors(this.form, e);
        if (unmatched.length) this.error.set(unmatched[0]);
      },
    });
  }
}
