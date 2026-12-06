import { Component, computed, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import type { InputFieldType } from '../form/form.models';

let nextInputId = 0;

/**
 * Themeable text-like input with its label, required marker and hint.
 *
 * It implements `ControlValueAccessor`, so it works with `ngModel` and
 * reactive forms as a normal text input would.
 */
@Component({
  selector: 'app-input-field',
  templateUrl: './input-field.component.html',
  styleUrl: './input-field.component.css',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => InputFieldComponent),
      multi: true,
    },
  ],
})
export class InputFieldComponent implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly type = input<InputFieldType>('text');
  readonly name = input<string>();
  readonly fieldId = input<string>();
  readonly placeholder = input<string>();
  readonly hint = input<string>();
  readonly required = input(false);
  readonly autocomplete = input('off');
  readonly min = input<string | number | null>(null);
  readonly max = input<string | number | null>(null);
  readonly step = input<string | number | null>(null);
  readonly maxlength = input<number | null>(null);
  readonly inputmode = input<string | null>(null);
  readonly spellcheck = input(false);

  protected readonly value = signal('');
  protected readonly formDisabled = signal(false);

  private readonly fallbackId = `sdk-input-${nextInputId++}`;
  protected readonly controlId = computed(
    () => this.fieldId() ?? this.name() ?? this.fallbackId,
  );
  protected readonly hintId = computed(() => `${this.controlId()}-hint`);

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: unknown): void {
    this.value.set(value == null ? '' : String(value));
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled.set(isDisabled);
  }

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.value.set(value);
    this.onChange(value);
  }

  protected onBlur(): void {
    this.onTouched();
  }
}
