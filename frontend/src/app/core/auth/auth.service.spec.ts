import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SILENT_ERRORS, SKIP_AUTH_REDIRECT } from '@core/http/api';
import { makeUser } from '../../../testing/fixtures';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  });

  afterEach(() => http.verify());

  async function signIn(user = makeUser()) {
    const session = auth.ensureSession();
    http.expectOne('/api/v1/auth/me').flush(user);
    await session;
  }

  describe('session probe', () => {
    it('asks the API once and shares the answer between callers', async () => {
      const first = auth.ensureSession();
      const second = auth.ensureSession();

      const req = http.expectOne('/api/v1/auth/me');
      expect(req.request.context.get(SILENT_ERRORS)).toBe(true);
      expect(req.request.context.get(SKIP_AUTH_REDIRECT)).toBe(true);
      req.flush(makeUser());

      expect(await first).toEqual(await second);
      expect(auth.isAuthenticated()).toBe(true);
      await auth.ensureSession();
      http.expectNone('/api/v1/auth/me');
    });

    it('resolves to null for a guest instead of failing', async () => {
      const session = auth.ensureSession();
      http.expectOne('/api/v1/auth/me').flush({ message: 'Unauthenticated.' }, { status: 401, statusText: 'Unauthorized' });

      expect(await session).toBeNull();
      expect(auth.isAuthenticated()).toBe(false);
      expect(auth.signedOutReason()).toBeNull();
    });

    it('remembers that the probe found a deactivated account', async () => {
      const session = auth.ensureSession();
      http
        .expectOne('/api/v1/auth/me')
        .flush({ message: 'This account has been deactivated.', code: 'ACCOUNT_DEACTIVATED' }, { status: 403, statusText: 'Forbidden' });

      expect(await session).toBeNull();
      expect(auth.signedOutReason()).toBe('deactivated');
    });
  });

  describe('permissions', () => {
    it('requires every listed permission for can() and one for canAny()', async () => {
      await signIn();

      expect(auth.can('transactions.view')).toBe(true);
      expect(auth.can('transactions.view', 'transactions.create')).toBe(true);
      expect(auth.can('transactions.view', 'users.view')).toBe(false);
      expect(auth.canAny('users.view', 'transactions.view')).toBe(true);
      expect(auth.canAny('users.view', 'roles.manage')).toBe(false);
    });

    it('lets a Super Admin do everything without listing permissions', async () => {
      await signIn(makeUser({ roles: ['Super Admin'], permissions: [] }));

      expect(auth.isSuperAdmin()).toBe(true);
      expect(auth.can('anything.at.all')).toBe(true);
      expect(auth.canAny('x', 'y')).toBe(true);
    });

    it('denies everything when signed out', () => {
      expect(auth.can('dashboard.view')).toBe(false);
      expect(auth.canAny('dashboard.view')).toBe(false);
    });
  });

  describe('login', () => {
    it('fetches the CSRF cookie before posting credentials', () => {
      const user = makeUser();
      let result: unknown;
      auth.login({ email: user.email, password: 'secret' }).subscribe((u) => (result = u));

      http.expectOne('/sanctum/csrf-cookie').flush(null);
      const post = http.expectOne('/api/v1/auth/login');
      expect(post.request.method).toBe('POST');
      expect(post.request.body).toEqual({ email: user.email, password: 'secret' });
      post.flush({ user });

      expect(result).toEqual(user);
      expect(auth.user()?.email).toBe(user.email);
    });

    it('keeps the known permission list when a response omits it', async () => {
      await signIn();
      auth.updateProfile({ name: 'Priya R.', email: 'finance@meridian.test', phone: null }).subscribe();
      http.expectOne('/api/v1/auth/me').flush(makeUser({ name: 'Priya R.', permissions: undefined }));

      expect(auth.user()?.name).toBe('Priya R.');
      expect(auth.can('transactions.create')).toBe(true);
    });
  });

  describe('ending the session', () => {
    it('clears the user and goes to login with the return URL and reason', async () => {
      await signIn();
      auth.endSession('/customers/7', 'expired');

      expect(auth.isAuthenticated()).toBe(false);
      expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/customers/7', reason: 'expired' } });
      expect(await auth.ensureSession()).toBeNull();
      http.expectNone('/api/v1/auth/me');
    });

    it.each(['/', '/login', '/login?returnUrl=%2Fx', '/forbidden'])('does not return to %s', (url) => {
      auth.endSession(url, 'expired');
      expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { reason: 'expired' } });
    });

    it('signs out on the server even if that request fails', async () => {
      await signIn();
      auth.logout();
      http.expectOne('/api/v1/auth/logout').flush(null, { status: 500, statusText: 'Server Error' });

      expect(auth.isAuthenticated()).toBe(false);
      expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: {} });
    });
  });
});
