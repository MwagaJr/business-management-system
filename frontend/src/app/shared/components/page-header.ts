import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

export interface Crumb {
  label: string;
  link?: string | unknown[];
}

/** Page title row: optional breadcrumb, title, subtitle, and projected action buttons. */
@Component({
  selector: 'app-page-header',
  imports: [RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (crumbs().length) {
      <nav class="crumbs" aria-label="Breadcrumb">
        @for (crumb of crumbs(); track $index) {
          @if (crumb.link) {
            <a [routerLink]="crumb.link">{{ crumb.label }}</a>
          } @else {
            <span>{{ crumb.label }}</span>
          }
          @if (!$last) {
            <mat-icon svgIcon="chevron_right" />
          }
        }
      </nav>
    }
    <div class="row-top">
      <div class="titles">
        <h1>{{ title() }}</h1>
        @if (subtitle()) {
          <p>{{ subtitle() }}</p>
        }
      </div>
      <div class="actions"><ng-content /></div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .crumbs { display: flex; align-items: center; gap: 2px; font-size: 12.5px; color: var(--mb-text-3); margin-bottom: 6px; }
    .crumbs a { color: var(--mb-text-2); }
    .crumbs mat-icon { width: 16px; height: 16px; }
    .row-top { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    h1 { font-size: 22px; line-height: 1.25; }
    p { margin: 4px 0 0; color: var(--mb-text-2); }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string | null>();
  readonly crumbs = input<Crumb[]>([]);
}
