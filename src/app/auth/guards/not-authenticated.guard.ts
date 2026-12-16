
import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthService } from '@auth/services/auth.service';
import { firstValueFrom } from 'rxjs';

export const NotAuthenticatedGuard: CanMatchFn = async () => {
 // console.log('NotAuthenticatedGuard');
  const authService = inject(AuthService);
  const router = inject(Router);

  const isAuthenticated = await firstValueFrom(authService.checkStatus());
  if (isAuthenticated) {
    router.navigateByUrl('/auth/login');
    return false;
  }
  //console.log('Status: ', isAuthenticated);
  return true;
}
