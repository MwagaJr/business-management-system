import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { AppSettingsService } from '@core/services/app-settings.service';
import { ToastService } from '@core/services/toast.service';
import { applyServerErrors, fieldError, passwordsMatch } from '@shared/utils/forms';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Create your account</h2>
    @if (allowRegistration()) {
      <p class="lead">An administrator assigns your access after you sign up.</p>

      @if (error()) {
        <div class="banner" role="alert"><mat-icon svgIcon="error" />{{ error() }}</div>
      }

      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <mat-form-field>
          <mat-label>Full name</mat-label>
          <input matInput formControlName="name" autocomplete="name" />
          <mat-error>{{ err('name', 'Name') }}</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Work email</mat-label>
          <input matInput type="email" formControlName="email" autocomplete="email" />
          <mat-error>{{ err('email', 'Email') }}</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Password</mat-label>
          <input matInput type="password" formControlName="password" autocomplete="new-password" />
          <mat-hint>At least 8 characters with upper and lower case letters and a number.</mat-hint>
          <mat-error>{{ err('password', 'Password') }}</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Confirm password</mat-label>
          <input matInput type="password" formControlName="password_confirmation" autocomplete="new-password" />
          <mat-error>{{ err('password_confirmation', 'Confirmation') }}</mat-error>
        </mat-form-field>
        <button mat-flat-button type="submit" class="submit" [disabled]="loading()">
          {{ loading() ? 'Creating account…' : 'Create account' }}
        </button>
      </form>
    } @else {
      <p class="lead">Self-registration is turned off for this workspace. Ask an administrator to invite you.</p>
    }
    <p class="switch">Already have an account? <a routerLink="/login">Sign in</a></p>
  `,
  styles: `
    h2 { font-size: 26px; letter-spacing: -0.02em; }
    .lead { color: var(--mb-text-2); margin: 6px 0 24px; }
    form { display: flex; flex-direction: column; gap: 8px; }
    .submit { height: 44px; margin-top: 8px; }
    .switch { text-align: center; color: var(--mb-text-2); margin-top: 20px; }
    .banner { display: flex; gap: 10px; padding: 10px 12px; border-radius: 8px; margin-bottom: 16px;
      background: var(--mb-expense-soft); color: var(--mb-expense); font-size: 13.5px; }
    .banner mat-icon { width: 20px; height: 20px; flex: none; }
  `,
})
export class Register {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly allowRegistration = inject(AppSettingsService).allowRegistration;
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      name: ['', [Validators.required, Validators.maxLength(120)]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      password_confirmation: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  protected err(name: keyof typeof this.form.controls, label: string): string {
    return fieldError(this.form.controls[name], label);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.auth.register(this.form.getRawValue()).subscribe({
      next: (user) => {
        this.toast.success(`Welcome, ${user.name}!`);
        void this.router.navigateByUrl('/');
      },
      error: (e) => {
        this.loading.set(false);
        const unmatched = applyServerErrors(this.form, e);
        if (unmatched.length) this.error.set(unmatched[0]);
      },
    });
  }
}
