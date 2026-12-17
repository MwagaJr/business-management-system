import { HttpContextToken, HttpErrorResponse } from '@angular/common/http';
import { ApiError } from '@core/models/api';

/** Base path of the versioned REST API (proxied to Laravel in development, same origin in production). */
export const API = '/api/v1';

/** Set on a request to stop the error interceptor from showing a toast (the caller handles it). */
export const SILENT_ERRORS = new HttpContextToken<boolean>(() => false);

/** Set on a request to stop a 401 from redirecting to the login page (used for the session probe). */
export const SKIP_AUTH_REDIRECT = new HttpContextToken<boolean>(() => false);

export type QueryParams = Record<string, string | number | boolean>;

/** Normalise any HTTP failure into the API's error envelope. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof HttpErrorResponse) {
    const body = error.error;
    if (body && typeof body === 'object' && 'message' in body) {
      return {
        message: String(body.message),
        code: String(body.code ?? 'HTTP_ERROR'),
        errors: body.errors,
      };
    }
    if (error.status === 0) {
      return { message: 'Cannot reach the server. Check your connection and try again.', code: 'NETWORK_ERROR' };
    }
    return { message: `Request failed (${error.status}).`, code: 'HTTP_ERROR' };
  }
  return { message: 'Something went wrong.', code: 'CLIENT_ERROR' };
}

/** Drop empty values so they never reach the query string. */
export function cleanParams(params: Record<string, unknown>): QueryParams {
  const result: QueryParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') continue;
    result[key] = value as string | number | boolean;
  }
  return result;
}
