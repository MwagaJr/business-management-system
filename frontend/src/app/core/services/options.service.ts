import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, shareReplay } from 'rxjs';
import { API } from '@core/http/api';
import { MetaOptions, Option } from '@core/models/api';

/** Enum values and labels from the API (statuses, types, payment methods...), fetched once. */
@Injectable({ providedIn: 'root' })
export class OptionsService {
  private readonly http = inject(HttpClient);

  private readonly options$: Observable<MetaOptions> = this.http
    .get<MetaOptions>(`${API}/meta/options`)
    .pipe(shareReplay({ bufferSize: 1, refCount: false }));

  readonly options = toSignal(this.options$);

  /** Label for an enum value, falling back to a humanised value. */
  label(list: keyof MetaOptions, value: string | null | undefined): string {
    if (!value) return '';
    const options = this.options()?.[list] as Option[] | string[] | undefined;
    const match = (options as Option[] | undefined)?.find?.((o) => typeof o === 'object' && o.value === value);
    return match?.label ?? humanize(value);
  }
}

export function humanize(value: string): string {
  const text = value.replace(/[_-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
