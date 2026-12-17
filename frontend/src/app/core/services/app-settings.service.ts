import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API, SILENT_ERRORS } from '@core/http/api';
import { PublicSettings } from '@core/models/api';

const DEFAULTS: PublicSettings = {
  company_name: 'Meridian BMS',
  company_logo_url: null,
  currency: 'USD',
  date_format: 'MMM d, y',
  allow_registration: false,
};

/**
 * Company-wide display settings (name, currency, date format), loaded before the app
 * renders so the money and date pipes format consistently everywhere.
 */
@Injectable({ providedIn: 'root' })
export class AppSettingsService {
  private readonly http = inject(HttpClient);
  private readonly state = signal<PublicSettings>(DEFAULTS);

  readonly settings = this.state.asReadonly();
  readonly companyName = computed(() => this.state().company_name);
  readonly currency = computed(() => this.state().currency);
  readonly dateFormat = computed(() => this.state().date_format);
  readonly allowRegistration = computed(() => this.state().allow_registration);
  /** "$", "€", "KSh"… for input prefixes. */
  readonly currencySymbol = computed(() => {
    try {
      const parts = new Intl.NumberFormat('en-US', { style: 'currency', currency: this.currency() }).formatToParts(0);
      return parts.find((p) => p.type === 'currency')?.value ?? this.currency();
    } catch {
      return this.currency();
    }
  });

  async load(): Promise<void> {
    try {
      const { data } = await firstValueFrom(
        this.http.get<{ data: PublicSettings }>(`${API}/settings/public`, {
          context: new HttpContext().set(SILENT_ERRORS, true),
        }),
      );
      this.state.set({ ...DEFAULTS, ...data });
    } catch {
      // The API is unreachable: keep defaults; pages will show their own error states.
    }
  }

  /** Apply settings saved on the Settings page without reloading. */
  patch(values: Partial<PublicSettings>): void {
    this.state.update((current) => ({ ...current, ...values }));
  }
}
