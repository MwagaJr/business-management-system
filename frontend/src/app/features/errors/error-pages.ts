import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { EmptyState } from '@shared/components/states';

@Component({
  selector: 'app-not-found',
  imports: [EmptyState, MatButtonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-empty-state icon="explore_off" title="Page not found"
        message="The page you are looking for does not exist or has moved.">
        <a mat-flat-button routerLink="/">Go to dashboard</a>
      </app-empty-state>
    </div>
  `,
})
export class NotFound {}

@Component({
  selector: 'app-forbidden',
  imports: [EmptyState, MatButtonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <app-empty-state icon="lock" title="You don't have access to this page"
        message="Your role does not include the permission this page needs. Ask an administrator if you need it.">
        <a mat-flat-button routerLink="/">Go to dashboard</a>
      </app-empty-state>
    </div>
  `,
})
export class Forbidden {}
