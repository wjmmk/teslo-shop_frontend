import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { FormUtils } from '@utils/form-utils';
import { startWith, switchMap } from 'rxjs';

@Component({
  selector: 'form-error-label',
  imports: [],
  templateUrl: './form-error-label.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormErrorLabelComponent {
  control = input.required<AbstractControl>();

  /**
   * `touched`, `errors` and `value` are mutable properties of the control, not signals.
   * With OnPush we re-evaluate whenever the control emits any event
   * (value, status, touched or pristine changes).
   */
  private readonly controlEvents = toSignal(
    toObservable(this.control).pipe(
      switchMap((control) => control.events.pipe(startWith(null)))
    ),
    { initialValue: null }
  );

  errorMessage = computed(() => {
    this.controlEvents();
    const control = this.control();
    const errors: ValidationErrors = control.errors || {};
    return control.touched && Object.keys(errors).length > 0
      ? FormUtils.getTextError(errors)
      : null;
  });
}
