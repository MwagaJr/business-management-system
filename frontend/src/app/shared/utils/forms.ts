import { AbstractControl, FormGroup } from '@angular/forms';
import { toApiError } from '@core/http/api';

/**
 * Put Laravel 422 messages on the matching form controls ("roles.0" maps to "roles").
 * Returns the messages that matched no control, so the caller can show them elsewhere.
 */
export function applyServerErrors(form: FormGroup, error: unknown): string[] {
  const { errors, message } = toApiError(error);
  if (!errors) return [message];

  const unmatched: string[] = [];
  for (const [field, messages] of Object.entries(errors)) {
    const control = form.get(field) ?? form.get(field.split('.')[0]);
    if (control) {
      control.setErrors({ ...(control.errors ?? {}), server: messages[0] });
      control.markAsTouched();
    } else {
      unmatched.push(messages[0]);
    }
  }
  return unmatched;
}

/** The message to show under a field: server message first, then client validators. */
export function fieldError(control: AbstractControl | null, label = 'This field'): string {
  const errors = control?.errors;
  if (!errors) return '';
  if (errors['server']) return errors['server'];
  if (errors['required']) return `${label} is required.`;
  if (errors['email']) return 'Enter a valid email address.';
  if (errors['minlength']) return `${label} must be at least ${errors['minlength'].requiredLength} characters.`;
  if (errors['maxlength']) return `${label} may not exceed ${errors['maxlength'].requiredLength} characters.`;
  if (errors['min']) return `${label} must be at least ${errors['min'].min}.`;
  if (errors['max']) return `${label} may not exceed ${errors['max'].max}.`;
  if (errors['pattern']) return `${label} has an invalid format.`;
  if (errors['mismatch']) return 'The passwords do not match.';
  if (errors['matDatepickerParse']) return 'Enter a valid date.';
  return `${label} is invalid.`;
}

/** Cross-field validator: password_confirmation must equal password. */
export function passwordsMatch(group: AbstractControl) {
  const password = group.get('password')?.value;
  const confirmation = group.get('password_confirmation');
  if (!confirmation) return null;
  const mismatch = !!confirmation.value && password !== confirmation.value;
  const { mismatch: _ignored, ...others } = confirmation.errors ?? {};
  confirmation.setErrors(mismatch ? { ...others, mismatch: true } : Object.keys(others).length ? others : null);
  return null;
}

/** Local date (not UTC) as YYYY-MM-DD for API payloads. */
export function toIsoDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

/** Parse YYYY-MM-DD as a local date for date pickers. */
export function fromIsoDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Trim strings and turn blank optional fields into null before sending. */
export function cleanPayload<T extends Record<string, unknown>>(values: T): T {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      result[key] = trimmed === '' ? null : trimmed;
    } else {
      result[key] = value ?? null;
    }
  }
  return result as T;
}
