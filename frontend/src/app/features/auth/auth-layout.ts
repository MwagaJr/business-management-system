import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterOutlet } from '@angular/router';
import { AppSettingsService } from '@core/services/app-settings.service';

/** Split-screen frame for the sign-in, registration and password pages. */
@Component({
  selector: 'app-auth-layout',
  imports: [RouterOutlet, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="brand-panel">
      <div class="brand">
        <div class="logo" aria-hidden="true">
          <svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 3c-5 4.5-5 21.5 0 26M16 3c5 4.5 5 21.5 0 26M3.5 16h25" fill="none" stroke="currentColor" stroke-width="2"/></svg>
        </div>
        <span>Meridian BMS</span>
      </div>

      <div class="pitch">
        <h1>Run the whole business from one place.</h1>
        <p>People, customers, money and stock, with the numbers behind every decision.</p>
        <ul>
          <li><mat-icon svgIcon="monitoring" /> Live revenue, expense and margin tracking</li>
          <li><mat-icon svgIcon="inventory_2" /> Stock ledger with weighted average costing</li>
          <li><mat-icon svgIcon="admin_panel_settings" /> Role-based access and a full audit trail</li>
          <li><mat-icon svgIcon="summarize" /> PDF and Excel reports in one click</li>
        </ul>
      </div>

      <div class="footer">{{ company() }}</div>
      <div class="meridians" aria-hidden="true"></div>
    </aside>

    <main class="form-panel">
      <div class="form-wrap">
        <router-outlet />
      </div>
    </main>
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(380px, 46%) 1fr; min-height: 100%; background: var(--mb-surface); }
    .brand-panel {
      position: relative; overflow: hidden; display: flex; flex-direction: column; justify-content: space-between;
      padding: 40px 48px; color: #e6e9f2;
      background: radial-gradient(1200px 600px at -10% 110%, #23408f 0%, transparent 60%),
        radial-gradient(800px 500px at 110% -10%, #1c2c5c 0%, transparent 55%), var(--mb-ink);
    }
    .meridians {
      position: absolute; right: -180px; bottom: -180px; width: 560px; height: 560px; border-radius: 50%; pointer-events: none;
      border: 1px solid rgb(142 166 255 / 0.22);
      background:
        radial-gradient(closest-side, transparent 98%, rgb(142 166 255 / 0.16) 99%, transparent 100%) center / 70% 100% no-repeat,
        radial-gradient(closest-side, transparent 98%, rgb(142 166 255 / 0.14) 99%, transparent 100%) center / 35% 100% no-repeat,
        linear-gradient(rgb(142 166 255 / 0.14), rgb(142 166 255 / 0.14)) center / 100% 1px no-repeat;
    }
    .brand { display: flex; align-items: center; gap: 12px; font-weight: 650; font-size: 16px; position: relative; }
    .logo { display: grid; place-items: center; width: 38px; height: 38px; border-radius: 10px;
      background: linear-gradient(135deg, #3d63f0, #1f3aa6); color: #fff; }
    .logo svg { width: 24px; height: 24px; }
    .pitch { position: relative; max-width: 460px; }
    h1 { font-size: 34px; line-height: 1.15; letter-spacing: -0.025em; color: #fff; font-weight: 700; }
    p { color: #a9b2c7; font-size: 15px; margin: 14px 0 28px; }
    ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 14px; }
    li { display: flex; align-items: center; gap: 12px; color: #cdd3e1; }
    li mat-icon { width: 20px; height: 20px; color: var(--mb-ink-accent); }
    .footer { position: relative; font-size: 12.5px; color: #6f7890; }

    .form-panel { display: grid; place-items: center; padding: 40px 24px; background: var(--mb-bg); }
    .form-wrap { width: 100%; max-width: 420px; }

    @media (max-width: 900px) {
      :host { grid-template-columns: 1fr; }
      .brand-panel { padding: 24px; }
      .pitch, .footer, .meridians { display: none; }
    }
  `,
})
export class AuthLayout {
  protected readonly company = inject(AppSettingsService).companyName;
}
