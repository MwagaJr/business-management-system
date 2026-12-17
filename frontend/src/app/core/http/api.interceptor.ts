import { HttpContextToken, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { ToastService } from '@core/services/toast.service';
import { SILENT_ERRORS, SKIP_AUTH_REDIRECT, toApiError } from './api';

const CSRF_RETRIED = new HttpContextToken<boolean>(() => false);

/**
 * Cross-cutting API behaviour:
 *  - sends cookies and asks for JSON;
 *  - 419 (CSRF token expired): fetch a fresh token and retry once;
 *  - 401: the session ended, so go to the login page;
 *  - 403 ACCOUNT_DEACTIVATED: sign out with an explanation;
 *  - other failures: show the API's message as a toast, unless the caller opted out
 *    with SILENT_ERRORS. Validation errors (422) are left to forms, and a 404 on a GET
 *    is left to the page (it shows its own "not found" state).
 */
export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api') && !req.url.startsWith('/sanctum')) {
    return next(req);
  }

  const auth = inject(AuthService);
  const toast = inject(ToastService);
  const router = inject(Router);

  const request = req.clone({ withCredentials: true, setHeaders: { Accept: 'application/json' } });

  return next(request).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) return throwError(() => error);

      const apiError = toApiError(error);

      if (error.status === 419 && !req.context.get(CSRF_RETRIED)) {
        req.context.set(CSRF_RETRIED, true);
        return auth.csrf().pipe(switchMap(() => next(request)));
      }

      if (error.status === 401 && !req.context.get(SKIP_AUTH_REDIRECT)) {
        auth.endSession(router.url, 'expired');
        return throwError(() => error);
      }

      if (error.status === 403 && apiError.code === 'ACCOUNT_DEACTIVATED' && !req.context.get(SKIP_AUTH_REDIRECT)) {
        auth.endSession(undefined, 'deactivated');
        return throwError(() => error);
      }

      const handledByPage = error.status === 422 || (error.status === 404 && req.method === 'GET');
      if (!req.context.get(SILENT_ERRORS) && !handledByPage) {
        toast.error(apiError.message);
      }

      return throwError(() => error);
    }),
  );
};
