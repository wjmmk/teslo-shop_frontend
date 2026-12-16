import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';

import { authInterceptor } from './auth.interceptor';
import { AuthService } from '@auth/services/auth.service';
import { environment } from '@environments/environment';

describe('authInterceptor', () => {
  let httpMock: HttpTestingController;
  let httpClient: HttpClient;
  const token = signal<string | null>('test-token');

  beforeEach(() => {
    token.set('test-token');

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { token: token.asReadonly() } },
      ],
    });

    httpMock = TestBed.inject(HttpTestingController);
    httpClient = TestBed.inject(HttpClient);
  });

  afterEach(() => httpMock.verify());

  it('adds the Bearer token to requests targeting our own API', () => {
    const url = `${environment.baseUrl}/products`;
    httpClient.get(url).subscribe();

    const req = httpMock.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe('Bearer test-token');
    req.flush({});
  });

  it('does NOT add the token to third-party URLs (no token leakage)', () => {
    const url = 'https://api.mercadopago.com/v1/payments';
    httpClient.get(url).subscribe();

    const req = httpMock.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('does NOT add the token to relative URLs outside the API', () => {
    httpClient.get('/assets/data.json').subscribe();

    const req = httpMock.expectOne('/assets/data.json');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('does not send "Bearer null" when there is no token', () => {
    token.set(null);
    const url = `${environment.baseUrl}/products`;
    httpClient.get(url).subscribe();

    const req = httpMock.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('overrides a caller-provided Authorization header instead of duplicating it', () => {
    const url = `${environment.baseUrl}/products`;
    httpClient.get(url, { headers: { Authorization: 'Bearer stale' } }).subscribe();

    const req = httpMock.expectOne(url);
    expect(req.request.headers.getAll('Authorization')).toEqual(['Bearer test-token']);
    req.flush({});
  });
});
