import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, CanMatchFn, Route, Router, RouterStateSnapshot, UrlSegment, UrlTree, provideRouter } from '@angular/router';
import { User } from '@core/models/api';
import { makeUser } from '../../../testing/fixtures';
import { AuthService } from './auth.service';
import { authGuard, guestAreaMatch, guestGuard, permissionGuard } from './guards';

describe('route guards', () => {
  let session: User | null;
  let reason: 'deactivated' | null;
  let router: Router;

  beforeEach(() => {
    session = null;
    reason = null;
    const can = (...p: string[]) => p.every((x) => session?.permissions?.includes(x) ?? false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            ensureSession: () => Promise.resolve(session),
            signedOutReason: () => reason,
            can,
            canAny: (...p: string[]) => p.some((x) => can(x)),
          },
        },
      ],
    });
    router = TestBed.inject(Router);
  });

  const run = <T>(fn: () => T) => runInInjectionContext(TestBed.inject(EnvironmentInjector), fn);
  const url = (tree: unknown) => (tree instanceof UrlTree ? router.serializeUrl(tree) : tree);
  const state = (path: string) => ({ url: path }) as RouterStateSnapshot;
  const route = {} as ActivatedRouteSnapshot;
  const snapshot = {} as Parameters<CanMatchFn>[2];

  describe('authGuard', () => {
    it('lets a signed-in user through', async () => {
      session = makeUser();
      expect(await run(() => authGuard(route, state('/customers')))).toBe(true);
    });

    it('sends a guest to login and remembers where they were going', async () => {
      expect(url(await run(() => authGuard(route, state('/customers/12?tab=history'))))).toBe(
        '/login?returnUrl=%2Fcustomers%2F12%3Ftab%3Dhistory',
      );
    });

    it('does not add a return URL for the home page', async () => {
      expect(url(await run(() => authGuard(route, state('/'))))).toBe('/login');
    });

    it('explains a deactivated account instead of offering to return', async () => {
      reason = 'deactivated';
      expect(url(await run(() => authGuard(route, state('/customers'))))).toBe('/login?reason=deactivated');
    });
  });

  describe('guestGuard', () => {
    it('lets a guest open the login page', async () => {
      expect(await run(() => guestGuard(route, state('/login')))).toBe(true);
    });

    it('sends a signed-in user to the dashboard', async () => {
      session = makeUser();
      expect(url(await run(() => guestGuard(route, state('/login'))))).toBe('/');
    });
  });

  describe('guestAreaMatch', () => {
    const segments = (...paths: string[]) => paths.map((p) => new UrlSegment(p, {}));

    it('matches "/" only for guests, so signed-in users reach the app shell', async () => {
      expect(await run(() => guestAreaMatch({} as Route, [], snapshot))).toBe(true);
      session = makeUser();
      expect(await run(() => guestAreaMatch({} as Route, [], snapshot))).toBe(false);
    });

    it('always matches the guest pages themselves', async () => {
      session = makeUser();
      expect(await run(() => guestAreaMatch({} as Route, segments('login'), snapshot))).toBe(true);
    });
  });

  describe('permissionGuard', () => {
    const withData = (data: Route['data']) => ({ data }) as Route;

    it('allows a user holding the permission', async () => {
      session = makeUser({ permissions: ['customers.view'] });
      expect(await run(() => permissionGuard(withData({ permission: 'customers.view' }), [], snapshot))).toBe(true);
    });

    it('sends a user without it to the forbidden page', async () => {
      session = makeUser({ permissions: ['customers.view'] });
      expect(url(await run(() => permissionGuard(withData({ permission: 'users.view' }), [], snapshot)))).toBe('/forbidden');
    });

    it('requires every permission in a list, or one of anyPermission', async () => {
      session = makeUser({ permissions: ['users.view'] });
      expect(url(await run(() => permissionGuard(withData({ permission: ['users.view', 'roles.manage'] }), [], snapshot)))).toBe('/forbidden');
      expect(await run(() => permissionGuard(withData({ anyPermission: ['roles.manage', 'users.view'] }), [], snapshot))).toBe(true);
    });

    it('lets a guest through so the auth guard can keep their deep link', async () => {
      expect(await run(() => permissionGuard(withData({ permission: 'users.view' }), [], snapshot))).toBe(true);
    });
  });
});
