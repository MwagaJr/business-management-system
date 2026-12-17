import { formatDate } from '@angular/common';
import { LOCALE_ID, Pipe, PipeTransform, inject } from '@angular/core';
import { AppSettingsService } from '@core/services/app-settings.service';
import { OptionsService, humanize } from '@core/services/options.service';
import { MetaOptions } from '@core/models/api';

const formatters = new Map<string, Intl.NumberFormat>();

function moneyFormatter(currency: string, compact: boolean): Intl.NumberFormat {
  const key = `${currency}|${compact}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      ...(compact
        ? { notation: 'compact', maximumFractionDigits: 1 }
        : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** Format an amount (string or number) in the company currency. `compact` gives $1.2M. */
export function formatMoney(value: string | number | null | undefined, currency: string, compact = false): string {
  if (value === null || value === undefined || value === '') return '—';
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? moneyFormatter(currency, compact).format(amount) : '—';
}

/**
 * Not pure: the company currency can change at runtime (Settings page) and is read from a
 * signal; formatter instances are cached, so this stays cheap.
 */
@Pipe({ name: 'money', pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly settings = inject(AppSettingsService);

  transform(value: string | number | null | undefined, mode: 'full' | 'compact' = 'full'): string {
    return formatMoney(value, this.settings.currency(), mode === 'compact');
  }
}

/** Dates in the company's chosen format ("MMM d, y" by default). `time` appends the time. */
@Pipe({ name: 'appDate', pure: false })
export class AppDatePipe implements PipeTransform {
  private readonly settings = inject(AppSettingsService);
  private readonly locale = inject(LOCALE_ID);

  transform(value: string | Date | null | undefined, withTime = false): string {
    if (!value) return '—';
    const format = this.settings.dateFormat() + (withTime ? ', HH:mm' : '');
    // Plain dates (2026-12-01) are calendar days: never shift them across time zones.
    const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value;
    return formatDate(date, format, this.locale);
  }
}

/** "3 hours ago" style timestamps for activity feeds. */
@Pipe({ name: 'relativeTime' })
export class RelativeTimePipe implements PipeTransform {
  private static readonly rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

  transform(value: string | null | undefined): string {
    if (!value) return '—';
    const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1000);
    const units: [Intl.RelativeTimeFormatUnit, number][] = [
      ['year', 31536000],
      ['month', 2592000],
      ['week', 604800],
      ['day', 86400],
      ['hour', 3600],
      ['minute', 60],
    ];
    for (const [unit, size] of units) {
      if (Math.abs(seconds) >= size) return RelativeTimePipe.rtf.format(Math.round(seconds / size), unit);
    }
    return 'just now';
  }
}

/** Plain number with thousands separators. */
@Pipe({ name: 'num' })
export class NumberPipe implements PipeTransform {
  private static readonly formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

  transform(value: string | number | null | undefined): string {
    if (value === null || value === undefined || value === '') return '—';
    const n = Number(value);
    return Number.isFinite(n) ? NumberPipe.formatter.format(n) : String(value);
  }
}

/** Label for an enum value from /meta/options, e.g. 'on_leave' | label:'employment_statuses'. */
@Pipe({ name: 'label', pure: false })
export class LabelPipe implements PipeTransform {
  private readonly options = inject(OptionsService);

  transform(value: string | null | undefined, list?: keyof MetaOptions): string {
    if (!value) return '—';
    return list ? this.options.label(list, value) : humanize(value);
  }
}

/** Two initials for avatars. */
@Pipe({ name: 'initials' })
export class InitialsPipe implements PipeTransform {
  transform(name: string | null | undefined): string {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }
}
