import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { applyServerErrors, fieldError } from '@shared/utils/forms';

@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (sent()) {
      <div class="done">
        <div class="badge"><mat-icon svgIcon="mark_email_read" /></div>
        <h2>Check your inbox</h2>
        <p class="lead">{{ sent() }}</p>
        <p class="hint">In development, emails are captured by Mailpit at <code>localhost:8025</code>.</p>
      </div>
    } @else {
      <h2>Forgot your password?</h2>
      <p class="lead">Enter your email and we'll send you a link to choose a new one.</p>
      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <mat-form-field>
          <mat-label>Email</mat-label>
          <input matInput type="email" formControlName="email" autocomplete="email" />
          <mat-error>{{ error() }}</mat-error>
        </mat-form-field>
        <button mat-flat-button type="submit" class="submit" [disabled]="loading()">
          {{ loading() ? 'Sending…' : 'Send reset link' }}
        </button>
      </form>
    }
    <p class="switch"><a routerLink="/login">Back to sign in</a></p>
  `,
  styles: `
    h2 { font-size: 26px; letter-spacing: -0.02em; }
    .lead { color: var(--mb-text-2); margin: 6px 0 24px; }
    form { display: flex; flex-direction: column; gap: 8px; }
    .submit { height: 44px; }
    .switch { text-align: center; margin-top: 20px; }
    .done { text-align: center; }
    .badge { display: inline-grid; place-items: center; width: 56px; height: 56px; border-radius: 16px; margin-bottom: 16px;
      background: var(--mb-income-soft); color: var(--mb-income); }
    .hint { font-size: 12.5px; color: var(--mb-text-3); }
    code { background: var(--mb-neutral-soft); padding: 1px 5px; border-radius: 4px; }
  `,
})
export class ForgotPassword {
  private readonly auth = inject(AuthService);
  protected readonly loading = signal(false);
  protected readonly sent = signal<string | null>(null);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  protected error(): string {
    return fieldError(this.form.controls.email, 'Email');
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.auth.forgotPassword(this.form.getRawValue().email).subscribe({
      next: ({ message }) => this.sent.set(message),
      error: (e) => {
        this.loading.set(false);
        applyServerErrors(this.form, e);
      },
    });
  }
}
