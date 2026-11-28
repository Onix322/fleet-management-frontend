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
import { Report } from '../../../models/fleet.models';
import { CapsuleComponent } from '../capsule/capsule.component';

const FALLBACK_IMAGE = 'assets/img/full-image.png';

@Component({
  selector: 'app-report-row',
  imports: [CapsuleComponent],
  templateUrl: './report-row.component.html',
  styleUrl: './report-row.component.css',
  host: {
    '(click)': 'select()',
  },
})
export class ReportRowComponent {
  readonly report = input.required<Report>();
  readonly expanded = input(false);
  /** Choose the first collapsed cell: vehicle details or the report period. */
  readonly primary = input<'vehicle' | 'period'>('vehicle');
  readonly rowClick = output<Report>();

  private readonly viewport = viewChild<ElementRef<HTMLElement>>('viewport');
  private readonly collapsedPanel = viewChild<ElementRef<HTMLElement>>('collapsedPanel');
  private readonly expandedPanel = viewChild<ElementRef<HTMLElement>>('expandedPanel');

  private readonly collapsedHeight = signal<number | null>(null);
  private readonly expandedHeight = signal<number | null>(null);

  /** Height that the wrapper animates to, matching the active state. */
  readonly contentHeight = computed(() => {
    const height = this.expanded() ? this.expandedHeight() : this.collapsedHeight();
    return height != null && height > 0 ? height : null;
  });

  readonly images = computed(() => {
    const urls = this.report().imageUrls?.filter(Boolean) ?? [];
    if (urls.length > 0) {
      return urls;
    }

    return [this.report().imageUrl || FALLBACK_IMAGE];
  });

  private readonly index = signal(0);
  private readonly visibleCount = signal(1);
  private readonly step = signal(0);

  /** How many images fit in the visible part of the carousel. */
  readonly canNavigate = computed(() => this.images().length > this.visibleCount());
  readonly canGoPrev = computed(() => this.index() > 0);
  readonly canGoNext = computed(() => this.index() < this.maxIndex());

  private readonly maxIndex = computed(() =>
    Math.max(0, this.images().length - this.visibleCount()),
  );

  /** Pixel offset applied to the image track for the slide animation. */
  readonly trackShift = computed(() => this.index() * this.step());

  /** Extra offset applied while the user drags the carousel with a finger/mouse. */
  private readonly dragOffset = signal(0);
  readonly isDragging = signal(false);
  readonly trackTransform = computed(
    () => `translateX(${-this.trackShift() - this.dragOffset()}px)`,
  );

  /** Enables transitions only after the first paint, so the initially open
   *  report is visible immediately instead of fading in. */
  readonly ready = signal(false);

  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragAxis: 'none' | 'horizontal' | 'vertical' = 'none';

  /**
   * Touch is driven by the primary input capability, never by the viewport
   * size. A desktop with an external mouse reports a fine pointer even if the
   * screen also has touch, so swipe stays disabled there.
   */
  private readonly coarsePointer =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)')
      : null;

  constructor() {
    afterNextRender(() => {
      const enable = () => this.ready.set(true);
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(enable);
      } else {
        enable();
      }
    });

    effect((onCleanup) => {
      const viewport = this.viewport()?.nativeElement;
      if (!viewport) {
        return;
      }

      const measure = () => this.measure(viewport);
      measure();

      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(measure);
        observer.observe(viewport);
        onCleanup(() => observer.disconnect());
      } else if (typeof window !== 'undefined') {
        window.addEventListener('resize', measure);
        onCleanup(() => window.removeEventListener('resize', measure));
      }
    });

    // Keep the current position valid when the report or the visible count changes.
    effect(() => {
      const maxIndex = this.maxIndex();
      this.index.update((index) => Math.min(index, maxIndex));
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

  readonly statusLabel = computed(() => {
    const status = this.report().status;
    return status === 'InProgress' ? 'In Progress' : status;
  });

  prev(event: Event): void {
    event.stopPropagation();
    this.index.update((index) => Math.max(0, index - 1));
  }

  next(event: Event): void {
    event.stopPropagation();
    this.index.update((index) => Math.min(this.maxIndex(), index + 1));
  }

  /** Starts a potential horizontal drag; vertical movement still scrolls the page. */
  onPointerDown(event: PointerEvent): void {
    if (!this.isTouchInput(event)) {
      return;
    }
    if ((event.target as Element | null)?.closest('button')) {
      return;
    }

    this.dragPointerId = event.pointerId;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragAxis = 'none';
    this.dragOffset.set(0);
  }

  onPointerMove(event: PointerEvent): void {
    if (event.pointerId !== this.dragPointerId) {
      return;
    }

    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;

    if (this.dragAxis === 'none') {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) {
        return;
      }

      this.dragAxis = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
      if (this.dragAxis === 'horizontal') {
        this.isDragging.set(true);
        try {
          (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
        } catch {
          // Pointer capture is a nicety; dragging still works without it.
        }
      }
    }

    if (this.dragAxis !== 'horizontal') {
      return;
    }

    // Positive values move the track left, revealing the next images.
    const wanted = this.dragStartX - event.clientX;
    const min = -this.trackShift();
    const max = this.maxIndex() * this.step() - this.trackShift();
    this.dragOffset.set(Math.min(max, Math.max(min, wanted)));
    event.preventDefault();
  }

  onPointerUp(event: PointerEvent): void {
    if (event.pointerId !== this.dragPointerId) {
      return;
    }

    const dragged = this.dragAxis === 'horizontal';
    const offset = this.dragOffset();
    const threshold = Math.max(24, Math.min(60, this.step() * 0.25));

    if (dragged && offset > threshold) {
      this.index.update((index) => Math.min(this.maxIndex(), index + 1));
    } else if (dragged && offset < -threshold) {
      this.index.update((index) => Math.max(0, index - 1));
    }

    this.endDrag(event);
  }

  onPointerCancel(event: PointerEvent): void {
    if (event.pointerId === this.dragPointerId) {
      this.endDrag(event);
    }
  }

  select(): void {
    this.rowClick.emit(this.report());
  }

  private isTouchInput(event: PointerEvent): boolean {
    if (event.pointerType === 'mouse') {
      return false;
    }

    // Fall back to the event type if matchMedia is unavailable.
    return this.coarsePointer ? this.coarsePointer.matches : event.pointerType === 'touch';
  }

  private endDrag(event: PointerEvent): void {
    const target = event.currentTarget as HTMLElement;
    try {
      if (target.hasPointerCapture?.(event.pointerId)) {
        target.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore a pointer that the browser already released.
    }

    this.dragPointerId = null;
    this.dragAxis = 'none';
    this.isDragging.set(false);
    this.dragOffset.set(0);
  }

  private measure(viewport: HTMLElement): void {
    const track = viewport.querySelector<HTMLElement>('.thumbs-track');
    const thumb = viewport.querySelector<HTMLElement>('.thumb');
    if (!track || !thumb) {
      return;
    }

    const gap = Number.parseFloat(getComputedStyle(track).columnGap) || 0;
    const thumbWidth = thumb.getBoundingClientRect().width;
    const viewportWidth = viewport.clientWidth;
    if (thumbWidth <= 0 || viewportWidth <= 0) {
      return;
    }

    const fit = Math.floor((viewportWidth + gap) / (thumbWidth + gap));
    const visibleCount = Math.max(1, fit);

    this.visibleCount.set(visibleCount);
    this.step.set(thumbWidth + gap);
    this.index.update((index) => Math.min(index, Math.max(0, this.images().length - visibleCount)));
  }
}
