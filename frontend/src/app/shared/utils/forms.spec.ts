import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { cleanParams } from '@core/http/api';
import { applyServerErrors, cleanPayload, fieldError, fromIsoDate, passwordsMatch, toIsoDate } from './forms';

const validationError = (errors: Record<string, string[]>) =>
  new HttpErrorResponse({ status: 422, error: { message: 'The given data was invalid.', code: 'VALIDATION_FAILED', errors } });

describe('applyServerErrors', () => {
  it('puts Laravel messages on the matching controls and returns the rest', () => {
    const form = new FormGroup({ email: new FormControl(''), roles: new FormControl<string[]>([]) });

    const unmatched = applyServerErrors(
      form,
      validationError({
        email: ['The email has already been taken.'],
        'roles.0': ['The selected role is invalid.'],
        account: ['Your trial has ended.'],
      }),
    );

    expect(form.controls.email.errors).toEqual({ server: 'The email has already been taken.' });
    expect(form.controls.email.touched).toBe(true);
    expect(fieldError(form.controls.roles)).toBe('The selected role is invalid.');
    expect(unmatched).toEqual(['Your trial has ended.']);
  });

  it('returns the general message when the error has no field details', () => {
    const form = new FormGroup({ name: new FormControl('') });
    const error = new HttpErrorResponse({ status: 409, error: { message: 'Category is in use.', code: 'CATEGORY_IN_USE' } });

    expect(applyServerErrors(form, error)).toEqual(['Category is in use.']);
    expect(form.valid).toBe(true);
  });
});

describe('fieldError', () => {
  it('prefers the server message, then explains each validator', () => {
    const control = new FormControl('', [Validators.required, Validators.minLength(8)]);
    expect(fieldError(control, 'Password')).toBe('Password is required.');

    control.setValue('abc');
    expect(fieldError(control, 'Password')).toBe('Password must be at least 8 characters.');

    control.setErrors({ server: 'Too common.' });
    expect(fieldError(control, 'Password')).toBe('Too common.');

    control.setErrors(null);
    expect(fieldError(control)).toBe('');
  });
});

describe('passwordsMatch', () => {
  it('flags only the confirmation field and clears the flag once fixed', () => {
    const form = new FormGroup(
      { password: new FormControl('Secret123'), password_confirmation: new FormControl('Secret12') },
      { validators: passwordsMatch },
    );
    expect(form.controls.password_confirmation.hasError('mismatch')).toBe(true);
    expect(fieldError(form.controls.password_confirmation)).toBe('The passwords do not match.');

    form.controls.password_confirmation.setValue('Secret123');
    expect(form.controls.password_confirmation.errors).toBeNull();
  });
});

describe('dates for the API', () => {
  it('uses the local calendar day, not UTC', () => {
    // 00:30 local on 1 Dec is still 30 Nov in UTC for zones east of UTC.
    expect(toIsoDate(new Date(2026, 11, 1, 0, 30))).toBe('2026-12-01');
    expect(toIsoDate('2026-12-01T15:00:00Z')).toBe('2026-12-01');
    expect(toIsoDate(null)).toBeNull();
  });

  it('round-trips a date string through the date picker', () => {
    const date = fromIsoDate('2026-02-28');
    expect(date?.getDate()).toBe(28);
    expect(toIsoDate(date)).toBe('2026-02-28');
    expect(fromIsoDate('')).toBeNull();
  });
});

describe('payload and query cleanup', () => {
  it('trims strings and sends blanks as null', () => {
    expect(cleanPayload({ name: '  Ada  ', phone: '   ', notes: undefined, salary: 0 })).toEqual({
      name: 'Ada',
      phone: null,
      notes: null,
      salary: 0,
    });
  });

  it('drops empty query parameters but keeps false and zero', () => {
    expect(cleanParams({ search: '', status: null, page: 0, low_stock: false, sort: '-date', x: undefined })).toEqual({
      page: 0,
      low_stock: false,
      sort: '-date',
    });
  });
});
