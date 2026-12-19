import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NavButtonComponent } from '../nav-button/nav-button.component';
import { PillComponent } from '../pill/pill.component';

const CONFIRM_FADE_MS = 240;

/** Modal confirmation prompt for destructive actions. */
@Component({
  selector: 'app-confirm-dialog',
  imports: [NavButtonComponent, PillComponent],
  templateUrl: './confirm-dialog.component.html',
  styleUrl: './confirm-dialog.component.css',
})
export class ConfirmDialogComponent {
  readonly open = input(false);
  readonly item = input<string | null>(null);
  readonly message = input<string | null>(null);
  readonly title = input('Delete');
  readonly confirmLabel = input('Delete');
  readonly cancelLabel = input('Cancel');
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly isClosing = signal(false);
  private readonly destroyRef = inject(DestroyRef);
  private closeTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly resolvedMessage = computed(() => {
    const custom = this.message()?.trim();
    if (custom) {
      return custom;
    }

    const item = this.item()?.trim();
    return item
      ? `Are you sure you want to delete: ${item}?`
      : 'Are you sure you want to delete?';
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.clearCloseTimer());

    effect(() => {
      const open = this.open();
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) {
        return;
      }

      if (open) {
        this.clearCloseTimer();
        this.isClosing.set(false);
        if (!dialog.hasAttribute('open')) {
          if (typeof dialog.showModal === 'function') {
            try {
              dialog.showModal();
            } catch {
              // Fall back to the plain `open` attribute outside real browsers.
            }
          }
          dialog.setAttribute('open', '');
        }
      } else if (dialog.hasAttribute('open') && this.closeTimer === null) {
        this.isClosing.set(true);
        this.closeTimer = setTimeout(() => {
          this.closeTimer = null;
          this.closeDialog(dialog);
          this.isClosing.set(false);
        }, this.fadeDuration());
      }
    });
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.cancel();
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === this.dialog()?.nativeElement) {
      this.cancel();
    }
  }

  protected confirm(): void {
    this.confirmed.emit();
  }

  protected cancel(): void {
    this.cancelled.emit();
  }

  private closeDialog(dialog: HTMLDialogElement): void {
    if (typeof dialog.close === 'function') {
      try {
        dialog.close();
      } catch {
        // No-op when opened through the fallback attribute.
      }
    }
    dialog.removeAttribute('open');
  }

  private fadeDuration(): number {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return CONFIRM_FADE_MS;
    }

    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 0
      : CONFIRM_FADE_MS;
  }

  private clearCloseTimer(): void {
    if (this.closeTimer !== null) {
      clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }
  }
}
