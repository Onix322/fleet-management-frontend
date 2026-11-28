import { Component, computed, effect, input, signal, untracked } from '@angular/core';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

/**
 * Tweens numeric values when plugin data changes. Text values are handled by
 * the parent components and are not affected.
 */
@Component({
  selector: 'app-animated-number',
  template: '{{ formatted() }}',
})
export class AnimatedNumberComponent {
  readonly value = input.required<number>();
  readonly decimals = input(0);
  readonly duration = input(420);

  protected readonly display = signal(0);
  protected readonly formatted = computed(() => this.display().toFixed(this.decimals()));
  private frame: number | null = null;

  constructor() {
    effect((onCleanup) => {
      const target = this.value();
      const reduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia(REDUCED_MOTION).matches;

      if (reduced || typeof requestAnimationFrame === 'undefined' || this.duration() <= 0) {
        this.display.set(target);
        return;
      }

      // Read outside the reactive graph: ticking `display` must not restart
      // the effect on every animation frame.
      const from = untracked(this.display);
      if (from === target) {
        return;
      }

      const startedAt = performance.now();
      const duration = this.duration();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - startedAt) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        this.display.set(from + (target - from) * eased);

        if (progress < 1) {
          this.frame = requestAnimationFrame(tick);
        }
      };

      this.frame = requestAnimationFrame(tick);
      onCleanup(() => {
        if (this.frame !== null) {
          cancelAnimationFrame(this.frame);
        }
      });
    });
  }
}
