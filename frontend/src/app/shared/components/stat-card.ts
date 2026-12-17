import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

/**
 * KPI tile: label, headline value, and the change against the comparison period.
 * `inverse` marks metrics where a rise is bad (expenses), so the colour flips.
 * `unit` 'pts' shows a change in percentage points (for margins) instead of percent.
 */
@Component({
  selector: 'app-stat-card',
  imports: [MatIconModule, MatTooltipModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="top">
      <span class="label">{{ label() }}</span>
      @if (icon()) {
        <span class="icon" [class]="tone()"><mat-icon [svgIcon]="icon()!" /></span>
      }
    </div>
    @if (loading()) {
      <span class="skeleton value-skeleton"></span>
      <span class="skeleton hint-skeleton"></span>
    } @else {
      <div class="value">{{ value() }}</div>
      <div class="foot">
        @if (trend(); as t) {
          <span class="change" [class]="t.tone" [matTooltip]="comparison() ?? ''">
            <mat-icon [svgIcon]="t.icon" />{{ t.text }}
          </span>
        }
        @if (hint()) {
          <span class="hint">{{ hint() }}</span>
        }
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 6px; padding: 18px 20px; background: var(--mb-surface);
      border: 1px solid var(--mb-border); border-radius: var(--mb-radius); box-shadow: var(--mb-shadow); min-width: 0; }
    .top { display: flex; align-items: center; justify-content: space-between; }
    .label { font-size: 12.5px; font-weight: 560; color: var(--mb-text-2); }
    .icon { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 9px;
      background: var(--mb-brand-soft); color: var(--mb-brand); }
    .icon mat-icon { width: 18px; height: 18px; }
    .icon.income { background: var(--mb-income-soft); color: var(--mb-income); }
    .icon.expense { background: var(--mb-expense-soft); color: var(--mb-expense); }
    .icon.warning { background: var(--mb-warning-soft); color: var(--mb-warning); }
    .value { font-size: 26px; font-weight: 680; letter-spacing: -0.02em; font-variant-numeric: tabular-nums;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .foot { display: flex; align-items: center; gap: 8px; min-height: 20px; font-size: 12.5px; }
    .change { display: inline-flex; align-items: center; gap: 2px; font-weight: 600; padding: 1px 6px 1px 2px; border-radius: 6px; }
    .change mat-icon { width: 16px; height: 16px; }
    .change.good { color: var(--mb-income); background: var(--mb-income-soft); }
    .change.bad { color: var(--mb-expense); background: var(--mb-expense-soft); }
    .change.flat { color: var(--mb-text-2); background: var(--mb-neutral-soft); }
    .hint { color: var(--mb-text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .value-skeleton { height: 30px; width: 60%; }
    .hint-skeleton { height: 14px; width: 40%; }
  `,
})
export class StatCard {
  readonly label = input.required<string>();
  readonly value = input<string | number | null>();
  readonly change = input<string | null>();
  readonly unit = input<'%' | 'pts'>('%');
  readonly inverse = input(false);
  readonly hint = input<string>();
  readonly comparison = input<string>();
  readonly icon = input<string>();
  readonly tone = input<'brand' | 'income' | 'expense' | 'warning'>('brand');
  readonly loading = input(false);

  // icons: trending_up trending_down trending_flat
  protected readonly trend = computed(() => {
    const raw = this.change();
    if (raw === null || raw === undefined) return null;
    const n = Number(raw);
    const direction = n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
    const good = direction === 'flat' ? null : (direction === 'up') !== this.inverse();
    const text = `${n > 0 ? '+' : ''}${n.toFixed(1)}${this.unit() === 'pts' ? ' pts' : '%'}`;
    return {
      text,
      icon: direction === 'flat' ? 'trending_flat' : direction === 'up' ? 'trending_up' : 'trending_down',
      tone: good === null ? 'flat' : good ? 'good' : 'bad',
    };
  });
}
