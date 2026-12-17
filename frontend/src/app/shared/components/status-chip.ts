import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { humanize } from '@core/services/options.service';

export type Tone = 'success' | 'danger' | 'warning' | 'info' | 'neutral' | 'brand';

/** Default tones for the status values used across the API. */
const TONES: Record<string, Tone> = {
  active: 'success',
  in_stock: 'success',
  income: 'success',
  purchase: 'success',
  return: 'info',
  opening: 'neutral',
  probation: 'info',
  lead: 'info',
  on_leave: 'warning',
  low_stock: 'warning',
  adjustment: 'warning',
  suspended: 'danger',
  out_of_stock: 'danger',
  expense: 'danger',
  sale: 'brand',
  damage: 'danger',
  terminated: 'neutral',
  inactive: 'neutral',
  created: 'success',
  updated: 'info',
  deleted: 'danger',
};

/** Compact pill with a coloured dot: <app-status-chip value="on_leave" />. */
@Component({
  selector: 'app-status-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': '"chip " + resolvedTone()' },
  template: `<span class="dot"></span>{{ label() || humanized() }}`,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 10px; border-radius: 999px;
      font-size: 12px; font-weight: 560; white-space: nowrap; background: var(--bg); color: var(--fg); }
    .dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
    :host(.success) { --bg: var(--mb-income-soft); --fg: var(--mb-income); }
    :host(.danger) { --bg: var(--mb-expense-soft); --fg: var(--mb-expense); }
    :host(.warning) { --bg: var(--mb-warning-soft); --fg: var(--mb-warning); }
    :host(.info) { --bg: var(--mb-info-soft); --fg: var(--mb-info); }
    :host(.brand) { --bg: var(--mb-brand-soft); --fg: var(--mb-brand); }
    :host(.neutral) { --bg: var(--mb-neutral-soft); --fg: var(--mb-text-2); }
  `,
})
export class StatusChip {
  readonly value = input.required<string | null | undefined>();
  readonly label = input<string>();
  readonly tone = input<Tone>();

  protected readonly resolvedTone = computed(() => this.tone() ?? TONES[this.value() ?? ''] ?? 'neutral');
  protected readonly humanized = computed(() => humanize(this.value() ?? ''));
}
