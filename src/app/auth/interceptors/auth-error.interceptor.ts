import { HttpErrorResponse, HttpEvent, HttpHandlerFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '@auth/services/auth.service';
import { environment } from '@environments/environment';
import { catchError, Observable, throwError } from 'rxjs';

/**
 * Auth endpoints already handle their own failures (AuthService.handleAuthError
 * performs the logout), so we skip them to avoid redirect loops.
 */
const AUTH_ENDPOINTS = ['/auth/login', '/auth/register', '/auth/check-status'];

const LOGIN_URL = '/auth/login';

/**
 * Session expired / invalid token (401) against our API: clear the session and
 * send the user to the login page.
 *
 * 403 is intentionally NOT handled here: it means "authenticated but not allowed"
 * (e.g. a non-admin hitting an admin endpoint), so the session is still valid.
 */
export function authErrorInterceptor(
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
): Observable<HttpEvent<unknown>> {
  const authService = inject(AuthService);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(environment.baseUrl);
  const isAuthEndpoint = AUTH_ENDPOINTS.some((endpoint) => req.url.startsWith(`${environment.baseUrl}${endpoint}`));

  return next(req).pipe(
    catchError((error: unknown) => {
      if (
        isApiRequest &&
        !isAuthEndpoint &&
        error instanceof HttpErrorResponse &&
        error.status === 401
      ) {
        authService.logout();
        if (!router.url.startsWith(LOGIN_URL)) {
          void router.navigateByUrl(LOGIN_URL);
        }
      }
      return throwError(() => error);
    })
  );
}
