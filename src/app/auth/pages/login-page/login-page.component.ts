import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@auth/services/auth.service';
import { FormUtils } from '@utils/form-utils';

@Component({
  selector: 'login-page',
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './login-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPageComponent {
  fb = inject(FormBuilder);
  formUtils = FormUtils;
  authService = inject(AuthService);
  router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  hasError = signal(false);
  isPosting = signal(false);

  loginForm = this.fb.group({
    email: ['', [Validators.required, Validators.email, Validators.minLength(4)]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });


  onLogin() {
    if (this.loginForm.invalid) {
      this.hasError.set(true);
      this.loginForm.reset();
      setTimeout(() => {
        this.hasError.set(false);
      }, 3000);
      return;
    }
    const { email = '', password } = this.loginForm.value;
    this.authService.login(email!, password!)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resp) => {
          this.isPosting.set(false);
          this.loginForm.reset();

          if(resp === true) {
            this.router.navigateByUrl('/');
            return;
          }
          // Aqui se maneja el error y se muestrar un mensaje al usuario
          this.hasError.set(true);
          setTimeout(() => {
            this.hasError.set(false);
          }, 3000);
        }
      });
  }
}
