import { Component, computed, input } from '@angular/core';

export type CapsuleVariant = 'default' | 'hero';

@Component({
  selector: 'app-capsule',
  templateUrl: './capsule.component.html',
  styleUrl: './capsule.component.css',
  host: {
    '[class.default]': 'variant() === "default"',
    '[class.hero]': 'variant() === "hero"',
    '[style.height]': 'hostHeight()',
  },
})
export class CapsuleComponent {
  readonly variant = input<CapsuleVariant>('default');
  readonly height = input<number>();

  protected readonly hostHeight = computed(() => {
    const height = this.height();
    return height != null ? `calc(${height} * var(--u))` : null;
  });
}
