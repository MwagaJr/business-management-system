import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { toApiError } from '@core/http/api';

/** Friendly "nothing here yet" panel with an optional call to action (projected). */
@Component({
  selector: 'app-empty-state',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="badge"><mat-icon [svgIcon]="icon()" /></div>
    <h3>{{ title() }}</h3>
    @if (message()) {
      <p>{{ message() }}</p>
    }
    <div class="cta"><ng-content /></div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 48px 24px; }
    .badge { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 14px;
      background: var(--mb-brand-soft); color: var(--mb-brand); margin-bottom: 14px; }
    h3 { font-size: 15px; }
    p { margin: 6px 0 0; color: var(--mb-text-2); max-width: 420px; }
    .cta:not(:empty) { margin-top: 16px; }
  `,
})
export class EmptyState {
  readonly icon = input('inbox');
  readonly title = input.required<string>();
  readonly message = input<string>();
}

/** Error panel for failed loads, with a retry button. */
@Component({
  selector: 'app-error-state',
  imports: [MatIconModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="badge"><mat-icon svgIcon="cloud_off" /></div>
    <h3>{{ title() }}</h3>
    <p>{{ message() }}</p>
    <button mat-stroked-button (click)="retry.emit()"><mat-icon svgIcon="refresh" /> Try again</button>
  `,
  styles: `
    :host { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 48px 24px; gap: 6px; }
    .badge { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 14px;
      background: var(--mb-expense-soft); color: var(--mb-expense); margin-bottom: 8px; }
    h3 { font-size: 15px; }
    p { margin: 0 0 12px; color: var(--mb-text-2); max-width: 420px; }
  `,
})
export class ErrorState {
  readonly error = input<unknown>();
  readonly title = input('Could not load this data');
  readonly retry = output<void>();
  protected readonly message = computed(() => toApiError(this.error()).message);
}

/** Placeholder rows while a table loads. */
@Component({
  selector: 'app-table-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (row of rowList(); track row) {
      <div class="row">
        <span class="skeleton circle"></span>
        <span class="skeleton" style="width: 28%"></span>
        <span class="skeleton" style="width: 18%"></span>
        <span class="skeleton" style="width: 14%"></span>
        <span class="skeleton" style="width: 10%; margin-left: auto"></span>
      </div>
    }
  `,
  styles: `
    .row { display: flex; align-items: center; gap: 24px; height: 52px; padding: 0 20px; border-bottom: 1px solid var(--mb-border); }
    .skeleton { height: 12px; }
    .circle { width: 28px; height: 28px; border-radius: 50%; flex: none; }
  `,
})
export class TableSkeleton {
  readonly rows = input(8);
  protected readonly rowList = computed(() => Array.from({ length: this.rows() }, (_, i) => i));
}
