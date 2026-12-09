import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

/**
 * Functional HTTP interceptor for centralized request error logging.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const message =
        error.error instanceof ErrorEvent
          ? `Client error: ${error.error.message}`
          : `HTTP ${error.status} on ${req.method} ${req.url}: ${error.message}`;
      console.error(message);
      return throwError(() => error);
    })
  );
};
