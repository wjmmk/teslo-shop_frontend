import { TestBed } from '@angular/core/testing';
import { Route, Router, UrlSegment } from '@angular/router';
import { of, throwError } from 'rxjs';

import { IsAdminGuard } from './is-admin.guard';
import { AuthService } from '@auth/services/auth.service';

describe('IsAdminGuard', () => {
  let routerSpy: jasmine.SpyObj<Router>;
  let authStatus: 'checking' | 'authenticated' | 'not-authenticated';
  let isAdmin: boolean;
  let checkStatus: jasmine.Spy;

  const run = () =>
    TestBed.runInInjectionContext(() =>
      IsAdminGuard({} as Route, [] as UrlSegment[])
    ) as Promise<boolean>;

  beforeEach(() => {
    authStatus = 'not-authenticated';
    isAdmin = false;
    checkStatus = jasmine.createSpy('checkStatus').and.callFake(() => of(authStatus === 'authenticated'));
    routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate']);
    spyOn(console, 'warn');
    spyOn(console, 'error');

    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: routerSpy },
        {
          provide: AuthService,
          useValue: {
            checkStatus,
            authStatus: () => authStatus,
            isAdmin: () => isAdmin,
          },
        },
      ],
    });
  });

  it('allows an authenticated admin', async () => {
    authStatus = 'authenticated';
    isAdmin = true;

    expect(await run()).toBeTrue();
    expect(checkStatus).toHaveBeenCalled();
    expect(routerSpy.navigate).not.toHaveBeenCalled();
  });

  it('redirects an unauthenticated user to /auth/login', async () => {
    expect(await run()).toBeFalse();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/auth/login']);
  });

  it('redirects an authenticated non-admin user to the home page', async () => {
    authStatus = 'authenticated';
    isAdmin = false;

    expect(await run()).toBeFalse();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/']);
  });

  it('redirects to /auth/login when checkStatus throws', async () => {
    checkStatus.and.returnValue(throwError(() => new Error('boom')));

    expect(await run()).toBeFalse();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/auth/login']);
  });
});
