import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { applyServerErrors, fieldError, passwordsMatch } from '@shared/utils/forms';

/** Target of the emailed link: /reset-password?token=…&email=… */
@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Choose a new password</h2>
    @if (!token()) {
      <p class="lead">This reset link is incomplete. Request a new one.</p>
      <a mat-flat-button routerLink="/forgot-password">Request a new link</a>
    } @else {
      <p class="lead">For {{ email() }}</p>
      @if (error()) {
        <div class="banner" role="alert"><mat-icon svgIcon="error" />{{ error() }}</div>
      }
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <mat-form-field>
          <mat-label>New password</mat-label>
          <input matInput type="password" formControlName="password" autocomplete="new-password" />
          <mat-hint>At least 8 characters with upper and lower case letters and a number.</mat-hint>
          <mat-error>{{ err('password', 'Password') }}</mat-error>
        </mat-form-field>
        <mat-form-field>
          <mat-label>Confirm new password</mat-label>
          <input matInput type="password" formControlName="password_confirmation" autocomplete="new-password" />
          <mat-error>{{ err('password_confirmation', 'Confirmation') }}</mat-error>
        </mat-form-field>
        <button mat-flat-button type="submit" class="submit" [disabled]="loading()">
          {{ loading() ? 'Saving…' : 'Reset password' }}
        </button>
      </form>
    }
  `,
  styles: `
    h2 { font-size: 26px; letter-spacing: -0.02em; }
    .lead { color: var(--mb-text-2); margin: 6px 0 24px; }
    form { display: flex; flex-direction: column; gap: 8px; }
    .submit { height: 44px; margin-top: 8px; }
    .banner { display: flex; gap: 10px; padding: 10px 12px; border-radius: 8px; margin-bottom: 16px;
      background: var(--mb-expense-soft); color: var(--mb-expense); font-size: 13.5px; }
    .banner mat-icon { width: 20px; height: 20px; flex: none; }
  `,
})
export class ResetPassword implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly token = input<string>();
  readonly email = input<string>();

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      email: [''],
      password: ['', [Validators.required, Validators.minLength(8)]],
      password_confirmation: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  ngOnInit(): void {
    this.form.patchValue({ email: this.email() ?? '' });
  }

  protected err(name: 'password' | 'password_confirmation', label: string): string {
    return fieldError(this.form.controls[name], label);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.auth.resetPassword({ ...this.form.getRawValue(), token: this.token() ?? '' }).subscribe({
      next: () => void this.router.navigate(['/login'], { queryParams: { reason: 'reset' } }),
      error: (e) => {
        this.loading.set(false);
        const unmatched = applyServerErrors(this.form, e);
        // Token or email problems come back on the "email" field.
        if (unmatched.length) this.error.set(unmatched[0]);
      },
    });
  }
}
