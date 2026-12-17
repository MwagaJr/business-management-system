import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { ToastService } from '@core/services/toast.service';
import { of } from 'rxjs';
import { SILENT_ERRORS, SKIP_AUTH_REDIRECT } from './api';
import { apiInterceptor } from './api.interceptor';

describe('apiInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  const auth = { endSession: vi.fn(), csrf: vi.fn(() => of(undefined)) };
  const toast = { error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: ToastService, useValue: toast },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    Object.defineProperty(TestBed.inject(Router), 'url', { get: () => '/finance/transactions?page=2' });
  });

  afterEach(() => backend.verify());

  const fail = (url: string, status: number, body: object = { message: `Failed ${status}`, code: 'X' }) =>
    backend.expectOne(url).flush(body, { status, statusText: 'Error' });

  it('sends cookies and asks for JSON on API calls', () => {
    http.get('/api/v1/customers').subscribe();
    const req = backend.expectOne('/api/v1/customers');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.get('Accept')).toBe('application/json');
    req.flush({});
  });

  it('leaves non-API requests alone', () => {
    http.get('/icons.svg', { responseType: 'text' }).subscribe();
    const req = backend.expectOne('/icons.svg');
    expect(req.request.withCredentials).toBe(false);
    req.flush('');
  });

  it('shows the API message for server errors', () => {
    http.post('/api/v1/products', {}).subscribe({ error: () => {} });
    fail('/api/v1/products', 409, { message: 'NB-1 still has stock.', code: 'PRODUCT_HAS_STOCK' });
    expect(toast.error).toHaveBeenCalledWith('NB-1 still has stock.');
  });

  it('leaves validation errors and missing records to the page', () => {
    http.post('/api/v1/customers', {}).subscribe({ error: () => {} });
    fail('/api/v1/customers', 422);
    http.get('/api/v1/customers/99').subscribe({ error: () => {} });
    fail('/api/v1/customers/99', 404);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('stays quiet when the caller handles errors itself', () => {
    http.get('/api/v1/settings', { context: new HttpContext().set(SILENT_ERRORS, true) }).subscribe({ error: () => {} });
    fail('/api/v1/settings', 500);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('ends the session on 401 and keeps the current page as return URL', () => {
    http.get('/api/v1/customers').subscribe({ error: () => {} });
    fail('/api/v1/customers', 401);
    expect(auth.endSession).toHaveBeenCalledWith('/finance/transactions?page=2', 'expired');
  });

  it('does not redirect on 401 for the session probe', () => {
    http.get('/api/v1/auth/me', { context: new HttpContext().set(SKIP_AUTH_REDIRECT, true).set(SILENT_ERRORS, true) }).subscribe({
      error: () => {},
    });
    fail('/api/v1/auth/me', 401);
    expect(auth.endSession).not.toHaveBeenCalled();
  });

  it('signs a deactivated account out with a reason', () => {
    http.get('/api/v1/customers').subscribe({ error: () => {} });
    fail('/api/v1/customers', 403, { message: 'Deactivated.', code: 'ACCOUNT_DEACTIVATED' });
    expect(auth.endSession).toHaveBeenCalledWith(undefined, 'deactivated');
  });

  it('refreshes the CSRF token once on 419 and retries the request', () => {
    let result: unknown;
    http.post('/api/v1/transactions', { amount: '10' }).subscribe((r) => (result = r));

    fail('/api/v1/transactions', 419);
    expect(auth.csrf).toHaveBeenCalledTimes(1);
    backend.expectOne('/api/v1/transactions').flush({ id: 7 });

    expect(result).toEqual({ id: 7 });
  });

  it('gives up after one CSRF retry', () => {
    let failed = false;
    http.post('/api/v1/transactions', {}).subscribe({ error: () => (failed = true) });

    fail('/api/v1/transactions', 419);
    fail('/api/v1/transactions', 419);

    expect(auth.csrf).toHaveBeenCalledTimes(1);
    expect(failed).toBe(true);
  });

  it('explains a network failure in plain words', () => {
    http.get('/api/v1/customers').subscribe({ error: () => {} });
    backend.expectOne('/api/v1/customers').error(new ProgressEvent('error'), { status: 0 });
    expect(toast.error).toHaveBeenCalledWith('Cannot reach the server. Check your connection and try again.');
  });
});
