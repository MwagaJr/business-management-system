import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler, Injectable } from '@angular/core';

/**
 * HTTP failures are reported to the user by the API interceptor (toast) or by the
 * form that made the request (field errors), so a call site without its own error
 * callback should not also surface as an unhandled error. Everything else (real
 * bugs) still goes to Angular's default handler.
 */
@Injectable()
export class AppErrorHandler extends ErrorHandler {
  override handleError(error: unknown): void {
    if (error instanceof HttpErrorResponse) return;
    super.handleError(error);
  }
}
