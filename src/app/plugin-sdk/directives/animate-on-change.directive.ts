import { Directive, ElementRef, effect, input } from '@angular/core';

/**
 * Replays a subtle enter animation whenever the bound value changes.
 * Plugins bind it to the data signal they render, so both the first fetch and
 * later observer/websocket updates animate without any extra wiring.
 */
@Directive({ selector: '[appAnimateOnChange]' })
export class AnimateOnChangeDirective {
  readonly trigger = input.required<unknown>({ alias: 'appAnimateOnChange' });

  constructor(private readonly element: ElementRef<HTMLElement>) {
    effect(() => {
      this.trigger();

      const node = this.element.nativeElement;
      node.classList.remove('data-updated');
      // Force a reflow so the same animation can replay back-to-back.
      void node.offsetWidth;
      node.classList.add('data-updated');
    });
  }
}
