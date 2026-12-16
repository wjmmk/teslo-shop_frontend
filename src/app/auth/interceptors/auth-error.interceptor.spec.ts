import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';

import { authErrorInterceptor } from './auth-error.interceptor';
import { AuthService } from '@auth/services/auth.service';
import { environment } from '@environments/environment';

describe('authErrorInterceptor', () => {
  let httpMock: HttpTestingController;
  let httpClient: HttpClient;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let routerSpy: jasmine.SpyObj<Router>;

  const api = environment.baseUrl;

  beforeEach(() => {
    authServiceSpy = jasmine.createSpyObj<AuthService>('AuthService', ['logout']);
    routerSpy = jasmine.createSpyObj<Router>('Router', ['navigateByUrl'], { url: '/admin/products' });
    routerSpy.navigateByUrl.and.resolveTo(true);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authErrorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: authServiceSpy },
        { provide: Router, useValue: routerSpy },
      ],
    });

    httpMock = TestBed.inject(HttpTestingController);
    httpClient = TestBed.inject(HttpClient);
  });

  afterEach(() => httpMock.verify());

  function fail(url: string, status: number): { error?: { status: number } } {
    const result: { error?: { status: number } } = {};
    httpClient.get(url).subscribe({ error: (err) => (result.error = err) });
    httpMock.expectOne(url).flush('error', { status, statusText: 'error' });
    return result;
  }

  it('logs out and redirects to /auth/login on 401 from the API', () => {
    const result = fail(`${api}/products`, 401);

    expect(authServiceSpy.logout).toHaveBeenCalledTimes(1);
    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/auth/login');
    expect(result.error?.status).toBe(401); // the error still reaches the caller
  });

  it('does NOT log out on 403 (authenticated but forbidden)', () => {
    const result = fail(`${api}/products`, 403);

    expect(authServiceSpy.logout).not.toHaveBeenCalled();
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
    expect(result.error?.status).toBe(403);
  });

  for (const endpoint of ['/auth/login', '/auth/register', '/auth/check-status']) {
    it(`ignores 401 from ${endpoint} to avoid redirect loops`, () => {
      fail(`${api}${endpoint}`, 401);

      expect(authServiceSpy.logout).not.toHaveBeenCalled();
      expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
    });
  }

  it('ignores 401 from third-party URLs', () => {
    fail('https://api.mercadopago.com/v1/payments', 401);

    expect(authServiceSpy.logout).not.toHaveBeenCalled();
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
  });

  it('ignores non-auth errors from the API (500)', () => {
    fail(`${api}/products`, 500);

    expect(authServiceSpy.logout).not.toHaveBeenCalled();
  });

  it('logs out but does not navigate again when already on the login page', () => {
    Object.defineProperty(routerSpy, 'url', { get: () => '/auth/login' });

    fail(`${api}/products`, 401);

    expect(authServiceSpy.logout).toHaveBeenCalledTimes(1);
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
  });

  it('lets successful responses pass through untouched', () => {
    let body: unknown;
    httpClient.get(`${api}/products`).subscribe((resp) => (body = resp));
    httpMock.expectOne(`${api}/products`).flush({ ok: true });

    expect(body).toEqual({ ok: true });
    expect(authServiceSpy.logout).not.toHaveBeenCalled();
  });
});
