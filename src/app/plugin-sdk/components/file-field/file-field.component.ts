import { Component, computed, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { ImageComponent } from '../image/image.component';

let nextFileId = 0;

/**
 * Themeable file picker with its label, required marker and hint.
 *
 * The form value is the selected `File` (or `null`), so it can be sent to an
 * upload service directly.
 */
@Component({
  selector: 'app-file-field',
  templateUrl: './file-field.component.html',
  styleUrl: './file-field.component.css',
  imports: [ImageComponent],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => FileFieldComponent),
      multi: true,
    },
  ],
})
export class FileFieldComponent implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly name = input<string>();
  readonly fieldId = input<string>();
  readonly hint = input<string>();
  readonly required = input(false);
  readonly accept = input<string>();
  readonly preview = input(false);
  readonly previewSrc = input<string | null>(null);
  readonly previewAlt = input<string>();
  readonly previewName = input<string>();
  readonly previewMeta = input<string | null>(null);
  readonly previewUploading = input(false);

  protected readonly formDisabled = signal(false);
  protected readonly selectedFile = signal<File | null>(null);
  protected readonly hasFile = computed(() => this.selectedFile() !== null);
  protected readonly hasPreview = computed(() => this.preview());
  protected readonly fileDetails = computed(() => {
    const file = this.selectedFile();
    return file ? `${formatBytes(file.size)} · Click to replace` : 'Click to browse';
  });

  private readonly fallbackId = `sdk-file-${nextFileId++}`;
  protected readonly controlId = computed(
    () => this.fieldId() ?? this.name() ?? this.fallbackId,
  );
  protected readonly hintId = computed(() => `${this.controlId()}-hint`);

  private onChange: (value: File | null) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: unknown): void {
    // A file input cannot be populated programmatically; the selected file is
    // owned by the browser and only changes through the user.
    this.selectedFile.set(value instanceof File ? value : null);
  }

  registerOnChange(fn: (value: File | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled.set(isDisabled);
  }

  protected onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.selectedFile.set(file);
    this.onChange(file);
  }

  protected onBlur(): void {
    this.onTouched();
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
