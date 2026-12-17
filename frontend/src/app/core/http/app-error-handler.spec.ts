import { HttpErrorResponse } from '@angular/common/http';
import { AppErrorHandler } from './app-error-handler';

describe('AppErrorHandler', () => {
  it('ignores HTTP failures, which the interceptor or the form already reported', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    new AppErrorHandler().handleError(new HttpErrorResponse({ status: 409 }));
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it('still reports real bugs', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    new AppErrorHandler().handleError(new TypeError('x is undefined'));
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
