import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppSettingsService } from '@core/services/app-settings.service';
import { AppDatePipe, InitialsPipe, MoneyPipe, NumberPipe, RelativeTimePipe, formatMoney } from './format.pipes';

describe('formatMoney', () => {
  it('formats decimal strings from the API exactly, with two places', () => {
    expect(formatMoney('1250.4', 'USD')).toBe('$1,250.40');
    expect(formatMoney('-36779.00', 'USD')).toBe('-$36,779.00');
    expect(formatMoney(0, 'USD')).toBe('$0.00');
  });

  it('abbreviates large amounts in compact mode', () => {
    expect(formatMoney('9582550.71', 'USD', true)).toBe('$9.6M');
    expect(formatMoney('530300', 'USD', true)).toBe('$530.3K');
  });

  it('uses the given currency', () => {
    expect(formatMoney('10', 'EUR')).toBe('€10.00');
    expect(formatMoney('10', 'KES')).toContain('10.00');
  });

  it('shows a dash for missing or unparsable values', () => {
    expect(formatMoney(null, 'USD')).toBe('—');
    expect(formatMoney('', 'USD')).toBe('—');
    expect(formatMoney('abc', 'USD')).toBe('—');
  });
});

describe('pipes that read company settings', () => {
  const currency = signal('USD');
  const dateFormat = signal('MMM d, y');

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MoneyPipe, AppDatePipe, { provide: AppSettingsService, useValue: { currency, dateFormat } }],
    });
  });

  it('money follows a currency change made in Settings', () => {
    const pipe = TestBed.inject(MoneyPipe);
    expect(pipe.transform('99.5')).toBe('$99.50');
    currency.set('GBP');
    expect(pipe.transform('99.5')).toBe('£99.50');
    currency.set('USD');
  });

  it('appDate never shifts a calendar date across time zones', () => {
    const pipe = TestBed.inject(AppDatePipe);
    expect(pipe.transform('2026-12-01')).toBe('Dec 1, 2026');
    dateFormat.set('dd/MM/y');
    expect(pipe.transform('2026-12-01')).toBe('01/12/2026');
    dateFormat.set('MMM d, y');
    expect(pipe.transform(null)).toBe('—');
  });
});

describe('small formatting pipes', () => {
  it('initials take the first and last name', () => {
    const pipe = new InitialsPipe();
    expect(pipe.transform('Melvina Dickens')).toBe('MD');
    expect(pipe.transform('Mack O\'Keefe III')).toBe('MI');
    expect(pipe.transform('  cher ')).toBe('C');
    expect(pipe.transform(null)).toBe('?');
  });

  it('num adds separators and keeps non-numbers as they are', () => {
    const pipe = new NumberPipe();
    expect(pipe.transform(3757)).toBe('3,757');
    expect(pipe.transform('12.345')).toBe('12.35');
    expect(pipe.transform('n/a')).toBe('n/a');
    expect(pipe.transform(undefined)).toBe('—');
  });

  it('relativeTime speaks in the largest sensible unit', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-16T12:00:00Z'));
    const pipe = new RelativeTimePipe();
    expect(pipe.transform('2026-12-16T11:59:40Z')).toBe('just now');
    expect(pipe.transform('2026-12-16T11:35:00Z')).toBe('25 minutes ago');
    expect(pipe.transform('2026-12-15T12:00:00Z')).toBe('yesterday');
    expect(pipe.transform('2026-11-16T12:00:00Z')).toBe('last month');
    vi.useRealTimers();
  });
});
