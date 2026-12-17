import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/** Only signed-in users; others go to /login with a return URL. */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (await auth.ensureSession()) return true;

  // A deactivated account cannot come back, so there is nowhere to return to.
  if (auth.signedOutReason() === 'deactivated') {
    return router.createUrlTree(['/login'], { queryParams: { reason: 'deactivated' } });
  }
  return router.createUrlTree(['/login'], state.url === '/' ? {} : { queryParams: { returnUrl: state.url } });
};

/** Only guests (login, register...); signed-in users go to the dashboard. */
export const guestGuard: CanActivateFn = async () => {
  // inject() only works before the first await.
  const auth = inject(AuthService);
  const router = inject(Router);
  return (await auth.ensureSession()) ? router.createUrlTree(['/']) : true;
};

/**
 * The guest layout and the app shell share the empty path. A signed-in user
 * at "/" must fall through to the shell, so the guest layout only matches "/"
 * for guests (who are then redirected to /login).
 */
export const guestAreaMatch: CanMatchFn = async (_route, segments) => {
  const auth = inject(AuthService);
  if (segments.length > 0) return true;
  return !(await auth.ensureSession());
};

/**
 * Route-level permission check. Reads `data.permission` (all required) or
 * `data.anyPermission` (one is enough). Runs after authGuard on the parent route.
 */
export const permissionGuard: CanMatchFn = async (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  // canMatch runs before the shell's canActivate. A guest is let through here so
  // authGuard can send them to /login with the URL they asked for.
  if (!(await auth.ensureSession())) return true;

  const all = (route.data?.['permission'] as string | string[] | undefined) ?? [];
  const any = (route.data?.['anyPermission'] as string[] | undefined) ?? [];
  const required = Array.isArray(all) ? all : [all];

  const allowed = auth.can(...required) && (any.length === 0 || auth.canAny(...any));
  return allowed ? true : router.createUrlTree(['/forbidden']);
};
