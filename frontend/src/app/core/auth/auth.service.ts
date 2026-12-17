import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, firstValueFrom, map, of, switchMap, tap } from 'rxjs';
import { API, SILENT_ERRORS, SKIP_AUTH_REDIRECT, toApiError } from '@core/http/api';
import { User } from '@core/models/api';

export const SUPER_ADMIN = 'Super Admin';

export interface LoginPayload {
  email: string;
  password: string;
  remember?: boolean;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
}

/**
 * Session state for the SPA. Authentication uses Sanctum's cookie flow:
 * GET /sanctum/csrf-cookie, then POST /auth/login; Angular sends X-XSRF-TOKEN automatically.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly currentUser = signal<User | null>(null);
  private session?: Promise<User | null>;
  private probeFailure: 'deactivated' | null = null;

  readonly user = this.currentUser.asReadonly();
  readonly isAuthenticated = computed(() => this.currentUser() !== null);
  readonly isSuperAdmin = computed(() => this.currentUser()?.roles.includes(SUPER_ADMIN) ?? false);
  private readonly permissionSet = computed(() => new Set(this.currentUser()?.permissions ?? []));

  /** True when the user holds every listed permission. Super Admin holds them all. */
  can(...permissions: string[]): boolean {
    if (this.isSuperAdmin()) return true;
    const granted = this.permissionSet();
    return permissions.every((p) => granted.has(p));
  }

  /** True when the user holds at least one of the listed permissions. */
  canAny(...permissions: string[]): boolean {
    return this.isSuperAdmin() || permissions.some((p) => this.permissionSet().has(p));
  }

  /** Resolve the current session once per page load (guards await this). */
  ensureSession(): Promise<User | null> {
    this.session ??= firstValueFrom(
      this.http
        .get<User>(`${API}/auth/me`, { context: new HttpContext().set(SILENT_ERRORS, true).set(SKIP_AUTH_REDIRECT, true) })
        .pipe(
          tap((user) => this.currentUser.set(user)),
          catchError((error: unknown) => {
            this.probeFailure = toApiError(error).code === 'ACCOUNT_DEACTIVATED' ? 'deactivated' : null;
            return of(null);
          }),
        ),
    );
    return this.session;
  }

  /** Why the session probe found no user, when it was not simply "signed out". */
  signedOutReason(): 'deactivated' | null {
    return this.probeFailure;
  }

  csrf(): Observable<void> {
    return this.http.get<void>('/sanctum/csrf-cookie');
  }

  login(payload: LoginPayload): Observable<User> {
    return this.csrf().pipe(
      switchMap(() => this.http.post<{ user: User }>(`${API}/auth/login`, payload, { context: silent() })),
      map(({ user }) => this.setUser(user)),
    );
  }

  register(payload: RegisterPayload): Observable<User> {
    return this.csrf().pipe(
      switchMap(() => this.http.post<{ user: User }>(`${API}/auth/register`, payload, { context: silent() })),
      map(({ user }) => this.setUser(user)),
    );
  }

  forgotPassword(email: string): Observable<{ message: string }> {
    return this.csrf().pipe(
      switchMap(() => this.http.post<{ message: string }>(`${API}/auth/forgot-password`, { email }, { context: silent() })),
    );
  }

  resetPassword(payload: { token: string; email: string; password: string; password_confirmation: string }) {
    return this.csrf().pipe(
      switchMap(() => this.http.post<{ message: string }>(`${API}/auth/reset-password`, payload, { context: silent() })),
    );
  }

  logout(): void {
    this.http
      .post(`${API}/auth/logout`, {}, { context: silent() })
      .pipe(catchError(() => of(null)))
      .subscribe(() => this.endSession());
  }

  updateProfile(payload: { name: string; email: string; phone: string | null }): Observable<User> {
    return this.http.put<User>(`${API}/auth/me`, payload, { context: silent() }).pipe(map((user) => this.setUser(user)));
  }

  changePassword(payload: { current_password: string; password: string; password_confirmation: string }) {
    return this.http.put<{ message: string }>(`${API}/auth/me/password`, payload, { context: silent() });
  }

  /** Re-read the user (roles or permissions may have changed). */
  refresh(): Observable<User> {
    return this.http.get<User>(`${API}/auth/me`).pipe(map((user) => this.setUser(user)));
  }

  /** Forget the session locally and go to the login page (after logout, 401 or deactivation). */
  endSession(returnUrl?: string, reason?: string): void {
    this.currentUser.set(null);
    this.session = Promise.resolve(null);
    const queryParams: Record<string, string> = {};
    const worthReturning = returnUrl && returnUrl !== '/' && !/^\/(login|forbidden)\b/.test(returnUrl);
    if (worthReturning) queryParams['returnUrl'] = returnUrl;
    if (reason) queryParams['reason'] = reason;
    void this.router.navigate(['/login'], { queryParams });
  }

  private setUser(user: User): User {
    // The login/profile responses may omit the flattened permission list; keep the known one.
    const merged = user.permissions ? user : { ...user, permissions: this.currentUser()?.permissions ?? [] };
    this.currentUser.set(merged);
    this.session = Promise.resolve(merged);
    return merged;
  }
}

function silent(): HttpContext {
  return new HttpContext().set(SILENT_ERRORS, true);
}
