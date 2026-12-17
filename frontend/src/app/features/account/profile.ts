import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { AuthService } from '@core/auth/auth.service';
import { ToastService } from '@core/services/toast.service';
import { PageHeader } from '@shared/components/page-header';
import { AppDatePipe, InitialsPipe, RelativeTimePipe } from '@shared/pipes/format.pipes';
import { applyServerErrors, cleanPayload, fieldError, passwordsMatch } from '@shared/utils/forms';

@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, PageHeader, AppDatePipe, InitialsPipe, RelativeTimePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page narrow">
      <app-page-header title="My profile" subtitle="Your personal details and password." />

      @if (user(); as u) {
        <div class="card hero">
          <span class="avatar lg">{{ u.name | initials }}</span>
          <div class="stack-tight">
            <h2>{{ u.name }}</h2>
            <span class="muted">{{ u.email }}</span>
            <div class="roles">
              @for (r of u.roles; track r) {
                <span class="role">{{ r }}</span>
              }
            </div>
          </div>
          <span class="spacer"></span>
          <div class="facts-inline subtle small">
            <span>Member since {{ u.created_at | appDate }}</span>
            <span>Last sign-in {{ u.last_login_at | relativeTime }}</span>
            @if (u.employee) {
              <span>{{ u.employee.job_title }} · {{ u.employee.employee_number }}</span>
            }
          </div>
        </div>
      }

      <div class="grid grid-2">
        <form class="card card-pad" [formGroup]="profile" (ngSubmit)="saveProfile()" novalidate>
          <h3>Personal details</h3>
          <mat-form-field>
            <mat-label>Full name</mat-label>
            <input matInput formControlName="name" autocomplete="name" />
            <mat-error>{{ err(profile.controls.name, 'Name') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Email</mat-label>
            <input matInput type="email" formControlName="email" autocomplete="email" />
            <mat-error>{{ err(profile.controls.email, 'Email') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Phone</mat-label>
            <input matInput formControlName="phone" autocomplete="tel" />
            <mat-error>{{ err(profile.controls.phone, 'Phone') }}</mat-error>
          </mat-form-field>
          <div class="form-actions">
            <button mat-flat-button type="submit" [disabled]="profile.pristine || savingProfile()">{{ savingProfile() ? 'Saving…' : 'Save details' }}</button>
          </div>
        </form>

        <form class="card card-pad" [formGroup]="password" (ngSubmit)="savePassword()" novalidate>
          <h3>Change password</h3>
          <mat-form-field>
            <mat-label>Current password</mat-label>
            <input matInput type="password" formControlName="current_password" autocomplete="current-password" />
            <mat-error>{{ err(password.controls.current_password, 'Current password') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>New password</mat-label>
            <input matInput type="password" formControlName="password" autocomplete="new-password" />
            <mat-hint>8+ characters, mixed case and a number.</mat-hint>
            <mat-error>{{ err(password.controls.password, 'Password') }}</mat-error>
          </mat-form-field>
          <mat-form-field>
            <mat-label>Confirm new password</mat-label>
            <input matInput type="password" formControlName="password_confirmation" autocomplete="new-password" />
            <mat-error>{{ err(password.controls.password_confirmation, 'Confirmation') }}</mat-error>
          </mat-form-field>
          <p class="subtle small">Other devices signed in with API tokens are signed out.</p>
          <div class="form-actions">
            <button mat-flat-button type="submit" [disabled]="savingPassword()">{{ savingPassword() ? 'Saving…' : 'Update password' }}</button>
          </div>
        </form>
      </div>
    </div>
  `,
  styles: `
    .narrow { max-width: 1000px; }
    .hero { display: flex; align-items: center; gap: 18px; padding: 20px 24px; flex-wrap: wrap; }
    .hero h2 { font-size: 18px; }
    .roles { display: flex; gap: 4px; margin-top: 6px; flex-wrap: wrap; }
    .role { font-size: 12px; padding: 2px 8px; border-radius: 6px; background: var(--mb-brand-soft); color: var(--mb-brand); }
    .facts-inline { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
    form h3 { font-size: 15px; margin-bottom: 16px; }
    form { display: flex; flex-direction: column; }
  `,
})
export class Profile {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly user = this.auth.user;
  protected readonly savingProfile = signal(false);
  protected readonly savingPassword = signal(false);

  protected readonly profile = this.fb.group({
    name: [this.user()?.name ?? '', [Validators.required, Validators.maxLength(120)]],
    email: [this.user()?.email ?? '', [Validators.required, Validators.email]],
    phone: [this.user()?.phone ?? ''],
  });

  protected readonly password = this.fb.group(
    {
      current_password: ['', Validators.required],
      password: ['', [Validators.required, Validators.minLength(8)]],
      password_confirmation: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  protected err(control: Parameters<typeof fieldError>[0], label: string): string {
    return fieldError(control, label);
  }

  protected saveProfile(): void {
    if (this.profile.invalid) {
      this.profile.markAllAsTouched();
      return;
    }
    this.savingProfile.set(true);
    this.auth.updateProfile(cleanPayload(this.profile.getRawValue())).subscribe({
      next: (user) => {
        this.savingProfile.set(false);
        this.profile.reset({ name: user.name, email: user.email, phone: user.phone ?? '' });
        this.toast.success('Your details were saved.');
      },
      error: (e) => {
        this.savingProfile.set(false);
        applyServerErrors(this.profile, e);
      },
    });
  }

  protected savePassword(): void {
    if (this.password.invalid) {
      this.password.markAllAsTouched();
      return;
    }
    this.savingPassword.set(true);
    this.auth.changePassword(this.password.getRawValue()).subscribe({
      next: () => {
        this.savingPassword.set(false);
        this.password.reset();
        this.toast.success('Your password was changed.');
      },
      error: (e) => {
        this.savingPassword.set(false);
        applyServerErrors(this.password, e);
      },
    });
  }
}
