import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { toApiError } from '@core/http/api';
import { AppSettingsService } from '@core/services/app-settings.service';
import { fieldError } from '@shared/utils/forms';

const DEMO_PASSWORD = 'Password123!';
const DEMO_ACCOUNTS = [
  { role: 'Super Admin', email: 'superadmin@meridian.test' },
  { role: 'Administrator', email: 'admin@meridian.test' },
  { role: 'Finance Manager', email: 'finance@meridian.test' },
  { role: 'HR Manager', email: 'hr@meridian.test' },
  { role: 'Sales Manager', email: 'sales@meridian.test' },
  { role: 'Inventory Manager', email: 'inventory@meridian.test' },
  { role: 'Viewer', email: 'viewer@meridian.test' },
];

@Component({
  selector: 'app-login',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Sign in</h2>
    <p class="lead">Welcome back. Sign in to continue to {{ company() }}</p>

    @if (notice(); as n) {
      <div class="banner info"><mat-icon svgIcon="info" />{{ n }}</div>
    }
    @if (error()) {
      <div class="banner error" role="alert"><mat-icon svgIcon="error" />{{ error() }}</div>
    }

    <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <mat-form-field>
        <mat-label>Email</mat-label>
        <input matInput type="email" formControlName="email" autocomplete="username" />
        <mat-error>{{ err('email', 'Email') }}</mat-error>
      </mat-form-field>

      <mat-form-field>
        <mat-label>Password</mat-label>
        <input matInput [type]="showPassword() ? 'text' : 'password'" formControlName="password" autocomplete="current-password" />
        <button mat-icon-button matSuffix type="button" (click)="showPassword.set(!showPassword())"
          [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'">
          <mat-icon [svgIcon]="showPassword() ? 'visibility_off' : 'visibility'" />
        </button>
        <mat-error>{{ err('password', 'Password') }}</mat-error>
      </mat-form-field>

      <div class="row between">
        <mat-checkbox formControlName="remember">Keep me signed in</mat-checkbox>
        <a routerLink="/forgot-password">Forgot password?</a>
      </div>

      <button mat-flat-button class="submit" type="submit" [disabled]="loading()">
        @if (loading()) {
          <mat-spinner diameter="18" />
        } @else {
          Sign in
        }
      </button>
    </form>

    @if (allowRegistration()) {
      <p class="switch">New here? <a routerLink="/register">Create an account</a></p>
    }

    <section class="demo">
      <div class="demo-head">
        <mat-icon svgIcon="key" />
        <span>Demo accounts <small>password <code>{{ demoPassword }}</code></small></span>
      </div>
      <div class="demo-grid">
        @for (account of demoAccounts; track account.email) {
          <button type="button" (click)="useDemo(account.email)">{{ account.role }}</button>
        }
      </div>
    </section>
  `,
  styles: `
    // icons: visibility visibility_off
    h2 { font-size: 26px; letter-spacing: -0.02em; }
    .lead { color: var(--mb-text-2); margin: 6px 0 24px; }
    form { display: flex; flex-direction: column; gap: 8px; }
    .between { display: flex; justify-content: space-between; align-items: center; margin: -4px 0 8px; font-size: 13.5px; }
    .submit { height: 44px; font-size: 15px; }
    .submit mat-spinner { margin: 0 auto; --mat-progress-spinner-active-indicator-color: currentColor; }
    .switch { text-align: center; color: var(--mb-text-2); margin-top: 20px; }
    .banner { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 8px; margin-bottom: 16px; font-size: 13.5px; }
    .banner mat-icon { width: 20px; height: 20px; flex: none; }
    .banner.error { background: var(--mb-expense-soft); color: var(--mb-expense); }
    .banner.info { background: var(--mb-info-soft); color: var(--mb-info); }
    .demo { margin-top: 28px; padding: 14px; border: 1px dashed var(--mb-border-strong); border-radius: 10px; background: var(--mb-surface); }
    .demo-head { display: flex; align-items: center; gap: 8px; font-weight: 600; font-size: 13px; margin-bottom: 10px; }
    .demo-head mat-icon { width: 18px; height: 18px; color: var(--mb-warning); }
    .demo-head small { font-weight: 400; color: var(--mb-text-3); margin-left: 6px; }
    code { background: var(--mb-neutral-soft); padding: 1px 5px; border-radius: 4px; }
    .demo-grid { display: flex; flex-wrap: wrap; gap: 6px; }
    .demo-grid button { border: 1px solid var(--mb-border); background: var(--mb-surface-2); color: var(--mb-text-2); border-radius: 999px;
      padding: 4px 10px; font: inherit; font-size: 12.5px; cursor: pointer; }
    .demo-grid button:hover { border-color: var(--mb-brand); color: var(--mb-brand); }
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly settings = inject(AppSettingsService);

  /** Query parameters (bound by the router). */
  readonly returnUrl = input<string>();
  readonly reason = input<string>();

  protected readonly company = this.settings.companyName;
  protected readonly allowRegistration = this.settings.allowRegistration;
  protected readonly demoAccounts = DEMO_ACCOUNTS;
  protected readonly demoPassword = DEMO_PASSWORD;
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly showPassword = signal(false);
  protected readonly notice = computed(() => {
    switch (this.reason()) {
      case 'expired':
        return 'Your session has ended. Please sign in again.';
      case 'deactivated':
        return 'Your account has been deactivated. Contact an administrator.';
      case 'reset':
        return 'Your password has been reset. Sign in with your new password.';
      default:
        return null;
    }
  });

  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    remember: [false],
  });

  protected err(name: 'email' | 'password', label: string): string {
    return fieldError(this.form.controls[name], label);
  }

  protected useDemo(email: string): void {
    this.form.patchValue({ email, password: DEMO_PASSWORD });
    this.submit();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);

    this.auth.login(this.form.getRawValue()).subscribe({
      next: () => {
        const target = this.returnUrl();
        void this.router.navigateByUrl(target && target.startsWith('/') && !target.startsWith('//') ? target : '/');
      },
      error: (e) => {
        this.loading.set(false);
        this.error.set(toApiError(e).errors?.['email']?.[0] ?? toApiError(e).message);
      },
    });
  }
}
