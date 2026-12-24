import { Component, ElementRef, input, output, viewChild } from '@angular/core';
import { ImageComponent } from '../image/image.component';

/** Themed, scroll-snap media gallery used by plugin profile pages. */
@Component({
  selector: 'app-media-carousel',
  imports: [ImageComponent],
  templateUrl: './media-carousel.component.html',
  styleUrl: './media-carousel.component.css',
  host: {
    '[class.compact]': 'compact()',
  },
})
export class MediaCarouselComponent {
  readonly items = input.required<readonly string[]>();
  readonly labels = input<readonly (string | null | undefined)[]>([]);
  readonly interactive = input(false);
  readonly preview = input(true);
  readonly itemPressed = output<number>();
  readonly label = input('Media');
  /** Denser tiles, used when the gallery sits inside an expanded row. */
  readonly compact = input(false);

  private readonly viewport = viewChild<ElementRef<HTMLElement>>('viewport');

  prev(): void {
    this.scroll(-1);
  }

  next(): void {
    this.scroll(1);
  }

  private scroll(direction: number): void {
    const viewport = this.viewport()?.nativeElement;
    if (!viewport) {
      return;
    }

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const amount = Math.max(240, viewport.clientWidth * 0.8);

    viewport.scrollBy({
      left: direction * amount,
      behavior: reduced ? 'auto' : 'smooth',
    });
  }
}
