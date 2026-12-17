import { ChangeDetectionStrategy, Component, effect, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { debounceTime, distinctUntilChanged } from 'rxjs';

/** Debounced search box that stays in sync with the URL-backed search value. */
@Component({
  selector: 'app-search-input',
  imports: [ReactiveFormsModule, MatIconModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-icon svgIcon="search" class="lead" />
    <input
      type="search"
      [formControl]="control"
      [placeholder]="placeholder()"
      [attr.aria-label]="placeholder()"
      (keydown.escape)="control.setValue('')"
    />
    @if (control.value) {
      <button mat-icon-button type="button" aria-label="Clear search" (click)="control.setValue('')">
        <mat-icon svgIcon="close" />
      </button>
    }
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 4px; height: 40px; padding: 0 4px 0 12px; min-width: 240px; flex: 1 1 280px;
      max-width: 420px; background: var(--mb-surface); border: 1px solid var(--mb-border-strong); border-radius: 8px; }
    :host:focus-within { border-color: var(--mb-brand); box-shadow: 0 0 0 3px var(--mb-brand-soft); }
    .lead { width: 18px; height: 18px; color: var(--mb-text-3); }
    input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; color: var(--mb-text); }
    input::-webkit-search-cancel-button { display: none; }
    button { --mat-icon-button-state-layer-size: 32px; padding: 4px; }
    button mat-icon { width: 18px; height: 18px; }
  `,
})
export class SearchInput {
  readonly value = input('');
  readonly placeholder = input('Search…');
  readonly search = output<string>();

  protected readonly control = new FormControl('', { nonNullable: true });

  constructor() {
    effect(() => {
      const value = this.value();
      if (value !== this.control.value) this.control.setValue(value, { emitEvent: false });
    });

    this.control.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((value) => this.search.emit(value));
  }
}
