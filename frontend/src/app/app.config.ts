import { provideHttpClient, withFetch, withInterceptors, withXsrfConfiguration } from '@angular/common/http';
import {
  ApplicationConfig,
  ErrorHandler,
  Injectable,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatIconRegistry } from '@angular/material/icon';
import { MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { DomSanitizer, Title } from '@angular/platform-browser';
import {
  RouterStateSnapshot,
  TitleStrategy,
  provideRouter,
  withComponentInputBinding,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router';
import { apiInterceptor } from '@core/http/api.interceptor';
import { AppErrorHandler } from '@core/http/app-error-handler';
import { AppSettingsService } from '@core/services/app-settings.service';
import { routes } from './app.routes';

/** Browser tab titles: "Employees · Northbridge Supplies Co." */
@Injectable()
class AppTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly settings = inject(AppSettingsService);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page = this.buildTitle(snapshot);
    const suffix = this.settings.companyName() || 'Meridian BMS';
    this.title.setTitle(page ? `${page} · ${suffix}` : suffix);
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: ErrorHandler, useClass: AppErrorHandler },
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
      withViewTransitions({ skipInitialTransition: true }),
    ),
    provideHttpClient(
      withFetch(),
      withInterceptors([apiInterceptor]),
      // Laravel sets XSRF-TOKEN; Angular echoes it as X-XSRF-TOKEN on same-origin writes.
      withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' }),
    ),
    provideNativeDateAdapter(),
    { provide: MAT_DATE_LOCALE, useValue: 'en-US' },
    { provide: TitleStrategy, useClass: AppTitleStrategy },
    { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline', subscriptSizing: 'dynamic' } },
    provideAppInitializer(() => {
      // Icons come from one generated SVG sprite (see scripts/build-icons.mjs).
      const registry = inject(MatIconRegistry);
      const sanitizer = inject(DomSanitizer);
      registry.addSvgIconSet(sanitizer.bypassSecurityTrustResourceUrl('icons.svg'));
      return inject(AppSettingsService).load();
    }),
  ],
};
