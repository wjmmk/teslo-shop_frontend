import { HttpEvent, HttpHandlerFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '@auth/services/auth.service';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';

/**
 * Adds the JWT only to requests targeting our own API, so the token is never
 * leaked to third parties (Mercado Pago, OpenAI, CDNs...) and never sent as "Bearer null".
 */
export function authInterceptor(req: HttpRequest<unknown>, next: HttpHandlerFn): Observable<HttpEvent<unknown>> {
  const authToken = inject(AuthService).token();

  if (!authToken || !req.url.startsWith(environment.baseUrl)) {
    return next(req);
  }

  return next(
    req.clone({
      headers: req.headers.set('Authorization', `Bearer ${authToken}`),
    })
  );
}
