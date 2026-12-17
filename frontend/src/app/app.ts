import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from '@core/services/theme.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<router-outlet />`,
  styles: `:host { display: block; height: 100%; }`,
})
export class App {
  // Instantiated here so the stored light/dark choice applies before the first page renders.
  protected readonly theme = inject(ThemeService);
}
