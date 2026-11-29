import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CapsuleComponent } from '../capsule/capsule.component';
import { MediaCarouselComponent } from '../media-carousel/media-carousel.component';
import { RowComponent } from '../row/row.component';
import type { ExpandableRowModel } from './expandable-row.models';

/**
 * Generic expandable row: a themed summary row that grows into a detail panel
 * with a media gallery. Both states stay mounted so the wrapper can animate
 * between their measured heights.
 */
@Component({
  selector: 'app-expandable-row',
  imports: [CapsuleComponent, MediaCarouselComponent, RowComponent],
  templateUrl: './expandable-row.component.html',
  styleUrl: './expandable-row.component.css',
  host: {
    '(click)': 'select()',
  },
})
export class ExpandableRowComponent {
  readonly row = input.required<ExpandableRowModel>();
  readonly expanded = input(false);
  readonly rowClick = output<void>();

  private readonly collapsedPanel = viewChild<ElementRef<HTMLElement>>('collapsedPanel');
  private readonly expandedPanel = viewChild<ElementRef<HTMLElement>>('expandedPanel');

  private readonly collapsedHeight = signal<number | null>(null);
  private readonly expandedHeight = signal<number | null>(null);

  /** Height that the wrapper animates to, matching the active state. */
  readonly contentHeight = computed(() => {
    const height = this.expanded() ? this.expandedHeight() : this.collapsedHeight();
    return height != null && height > 0 ? height : null;
  });

  readonly images = computed(() => this.row().images?.filter(Boolean) ?? []);

  /** Enables transitions only after the first paint, so the initially open
   *  row is visible immediately instead of fading in. */
  readonly ready = signal(false);

  constructor() {
    afterNextRender(() => {
      const enable = () => this.ready.set(true);
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(enable);
      } else {
        enable();
      }
    });

    // Measure both states so the wrapper can tween between them consistently,
    // whatever the viewport makes each state's natural height.
    effect((onCleanup) => {
      const collapsedEl = this.collapsedPanel()?.nativeElement;
      const expandedEl = this.expandedPanel()?.nativeElement;
      if (!collapsedEl || !expandedEl) {
        return;
      }

      const measure = () => {
        this.collapsedHeight.set(collapsedEl.getBoundingClientRect().height);
        this.expandedHeight.set(expandedEl.getBoundingClientRect().height);
      };
      measure();

      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(measure);
        observer.observe(collapsedEl);
        observer.observe(expandedEl);
        onCleanup(() => observer.disconnect());
      } else if (typeof window !== 'undefined') {
        window.addEventListener('resize', measure);
        onCleanup(() => window.removeEventListener('resize', measure));
      }
    });
  }

  select(): void {
    this.rowClick.emit();
  }
}
