import { Directive, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';
import { AuthService } from '@core/auth/auth.service';

/**
 * Renders its template only when the user holds the permission(s).
 *   <button *appCan="'employees.create'">Add</button>
 *   <a *appCan="['users.view', 'roles.manage']; any: true">Administration</a>
 * The API enforces the same permissions; this only keeps the UI honest.
 */
@Directive({ selector: '[appCan]' })
export class CanDirective {
  private readonly auth = inject(AuthService);
  private readonly template = inject(TemplateRef<unknown>);
  private readonly container = inject(ViewContainerRef);

  readonly appCan = input.required<string | string[]>();
  readonly appCanAny = input(false);
  private rendered = false;

  constructor() {
    effect(() => {
      const permissions = this.appCan();
      const list = Array.isArray(permissions) ? permissions : [permissions];
      const allowed = this.appCanAny() ? this.auth.canAny(...list) : this.auth.can(...list);

      if (allowed && !this.rendered) {
        this.container.createEmbeddedView(this.template);
        this.rendered = true;
      } else if (!allowed && this.rendered) {
        this.container.clear();
        this.rendered = false;
      }
    });
  }
}
