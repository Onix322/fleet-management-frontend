import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  forwardRef,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import type { SelectOption } from '../form/form.models';

let nextSelectId = 0;

/**
 * Themeable select with its label, required marker, hint and options.
 *
 * It implements `ControlValueAccessor`, so it works with `ngModel` and
 * reactive forms as a normal select would.
 *
 * The menu is rendered in the browser top layer (Popover API), so it is not
 * clipped by the `overflow: hidden` of the capsules that usually contain it.
 */
@Component({
  selector: 'app-select-field',
  templateUrl: './select-field.component.html',
  styleUrl: './select-field.component.css',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SelectFieldComponent),
      multi: true,
    },
  ],
})
export class SelectFieldComponent implements ControlValueAccessor, OnDestroy {
  /** Only one select menu can be open at a time. */
  private static openInstance: SelectFieldComponent | null = null;

  readonly label = input.required<string>();
  readonly options = input<readonly SelectOption[]>([]);
  readonly name = input<string>();
  readonly fieldId = input<string>();
  readonly hint = input<string>();
  readonly required = input(false);
  readonly placeholder = input('Select an option');

  protected readonly value = signal('');
  protected readonly formDisabled = signal(false);
  protected readonly open = signal(false);
  protected readonly activeIndex = signal(-1);

  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');

  private readonly fallbackId = `sdk-select-${nextSelectId++}`;
  protected readonly controlId = computed(
    () => this.fieldId() ?? this.name() ?? this.fallbackId,
  );
  protected readonly labelId = computed(() => `${this.controlId()}-label`);
  protected readonly hintId = computed(() => `${this.controlId()}-hint`);
  protected readonly listboxId = computed(() => `${this.controlId()}-listbox`);

  protected readonly selectedOption = computed(
    () => this.options().find((option) => option.value === this.value()) ?? null,
  );

  protected readonly activeDescendant = computed(() => {
    const index = this.activeIndex();
    return this.open() && index >= 0 ? this.optionId(index) : null;
  });

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  private typeaheadBuffer = '';
  private typeaheadTimer = 0;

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
    if (isDisabled) {
      this.close();
    }
  }

  ngOnDestroy(): void {
    this.close(false);
    window.clearTimeout(this.typeaheadTimer);
  }

  protected optionId(index: number): string {
    return `${this.controlId()}-option-${index}`;
  }

  protected toggle(): void {
    if (this.formDisabled()) {
      return;
    }

    if (this.open()) {
      this.close();
    } else {
      this.openMenu();
    }
  }

  protected choose(index: number): void {
    const option = this.options()[index];
    if (!option || option.disabled) {
      return;
    }

    this.value.set(option.value);
    this.onChange(option.value);
    this.close(true);
  }

  protected setActive(index: number): void {
    const option = this.options()[index];
    if (!option || option.disabled) {
      return;
    }

    this.activeIndex.set(index);

    const optionEl = this.panelRef()?.nativeElement.querySelectorAll('.select-option')[
      index
    ] as HTMLElement | undefined;
    optionEl?.scrollIntoView({ block: 'nearest' });
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.formDisabled()) {
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (this.open()) {
          this.moveActive(1);
        } else {
          this.openMenu();
        }
        break;

      case 'ArrowUp':
        event.preventDefault();
        if (this.open()) {
          this.moveActive(-1);
        } else {
          this.openMenu(true);
        }
        break;

      case 'Home':
        if (this.open()) {
          event.preventDefault();
          this.setActive(this.firstEnabled());
        }
        break;

      case 'End':
        if (this.open()) {
          event.preventDefault();
          this.setActive(this.lastEnabled());
        }
        break;

      case 'Enter':
      case ' ':
        if (this.open()) {
          event.preventDefault();
          this.choose(this.activeIndex());
        }
        break;

      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          this.close();
        }
        break;

      case 'Tab':
        if (this.open()) {
          this.close();
        }
        break;

      default:
        if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key.length === 1) {
          this.typeahead(event.key);
        }
    }
  }

  private openMenu(preferLast = false): void {
    const panel = this.panelRef()?.nativeElement;
    if (!panel) {
      return;
    }

    if (SelectFieldComponent.openInstance !== this) {
      SelectFieldComponent.openInstance?.close();
      SelectFieldComponent.openInstance = this;
    }

    this.open.set(true);

    try {
      if (!panel.matches(':popover-open')) {
        panel.showPopover();
      }
    } catch {
      // Older engines without the Popover API: the menu still renders inline.
    }

    const selectedIndex = this.options().findIndex(
      (option) => option.value === this.value() && !option.disabled,
    );
    const initialIndex = selectedIndex >= 0
      ? selectedIndex
      : preferLast
        ? this.lastEnabled()
        : this.firstEnabled();
    if (initialIndex >= 0) {
      this.setActive(initialIndex);
    } else {
      this.activeIndex.set(-1);
    }

    this.positionMenu();

    window.addEventListener('resize', this.onViewportChange, { passive: true });
    window.addEventListener('scroll', this.onViewportChange, true);
    document.addEventListener('pointerdown', this.onDocumentPointerDown, true);
  }

  private close(restoreFocus = false): void {
    if (!this.open()) {
      return;
    }

    this.open.set(false);
    this.activeIndex.set(-1);

    if (SelectFieldComponent.openInstance === this) {
      SelectFieldComponent.openInstance = null;
    }

    const panel = this.panelRef()?.nativeElement;
    try {
      if (panel?.matches(':popover-open')) {
        panel.hidePopover();
      }
    } catch {
      // Nothing to hide when the Popover API is unavailable.
    }

    window.removeEventListener('resize', this.onViewportChange);
    window.removeEventListener('scroll', this.onViewportChange, true);
    document.removeEventListener('pointerdown', this.onDocumentPointerDown, true);

    this.onTouched();

    if (restoreFocus) {
      this.triggerRef()?.nativeElement.focus();
    }
  }

  private moveActive(direction: 1 | -1): void {
    const options = this.options();
    let index = this.activeIndex();

    for (let step = 0; step < options.length; step += 1) {
      index += direction;
      if (index < 0 || index >= options.length) {
        return;
      }
      if (!options[index].disabled) {
        this.setActive(index);
        return;
      }
    }
  }

  private firstEnabled(): number {
    return this.options().findIndex((option) => !option.disabled);
  }

  private lastEnabled(): number {
    const options = this.options();
    for (let index = options.length - 1; index >= 0; index -= 1) {
      if (!options[index].disabled) {
        return index;
      }
    }
    return -1;
  }

  private typeahead(character: string): void {
    this.typeaheadBuffer += character.toLowerCase();
    window.clearTimeout(this.typeaheadTimer);
    this.typeaheadTimer = window.setTimeout(() => {
      this.typeaheadBuffer = '';
    }, 500);

    if (!this.open()) {
      this.openMenu();
    }

    const options = this.options();
    const matches = (option: SelectOption): boolean =>
      !option.disabled && option.label.toLowerCase().startsWith(this.typeaheadBuffer);

    const from = Math.max(this.activeIndex(), 0);
    const next = options.findIndex((option, index) => index >= from && matches(option));
    const wrapped = next >= 0 ? next : options.findIndex(matches);

    if (wrapped >= 0) {
      this.setActive(wrapped);
    }
  }

  /**
   * Places the top-layer menu under the trigger, or above it when there is no
   * room below. Coordinates are viewport based because the menu is fixed.
   */
  private positionMenu(): void {
    const trigger = this.triggerRef()?.nativeElement;
    const panel = this.panelRef()?.nativeElement;
    if (!trigger || !panel) {
      return;
    }

    const rect = trigger.getBoundingClientRect();
    const gap = 6;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = rect.width;
    const height = panel.offsetHeight;
    const spaceBelow = viewportHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openAbove = spaceBelow < height && spaceAbove > spaceBelow;

    const top = openAbove
      ? Math.max(8, rect.top - height - gap)
      : Math.min(rect.bottom + gap, Math.max(8, viewportHeight - height - 8));
    const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportWidth - width - 8));

    panel.style.width = `${width}px`;
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
    panel.dataset['placement'] = openAbove ? 'top' : 'bottom';
  }

  private readonly onViewportChange = (): void => {
    if (!this.open()) {
      return;
    }

    const trigger = this.triggerRef()?.nativeElement;
    if (trigger) {
      const rect = trigger.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        this.close();
        return;
      }
    }

    this.positionMenu();
  };

  private readonly onDocumentPointerDown = (event: PointerEvent): void => {
    const target = event.target as Node;
    if (this.triggerRef()?.nativeElement.contains(target)) {
      return;
    }
    if (this.panelRef()?.nativeElement.contains(target)) {
      return;
    }
    this.close();
  };
}
