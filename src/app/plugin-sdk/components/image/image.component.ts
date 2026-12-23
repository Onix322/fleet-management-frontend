import { NgTemplateOutlet } from '@angular/common';
import {
  Component, computed,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type {ImageFit} from './image.models';
import { SkeletonComponent } from '../skeleton/skeleton.component';

/** Must stay in sync with `--duration-base`, the fade used by the preview. */
const PREVIEW_FADE_MS = 240;
const MAX_ZOOM = 5;
const ZOOM_STEP = 1.05;
/** Double click zoom-in level: noticeable, but not overwhelming. */
const DOUBLE_CLICK_ZOOM = 2;
const DEFAULT_LOAD_TIMEOUT_MS = 15_000;

type ImageLoadState = 'loading' | 'loaded' | 'error';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Keeps transforms on tidy values instead of long floating point noise. */
function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Generic image with an optional full-size preview.
 *
 * The SDK owns the rendering and the preview mechanics, so plugins never use a
 * raw `<img>` for content: they pass a source and the component decides how it
 * behaves. With `preview` enabled (the default) clicking the image opens a
 * modal with the larger version; extra content can be projected later through
 * the `[image-preview]` slot without changing the SDK.
 *
 * The preview is a native `<dialog>`, so focus trapping, Escape handling and
 * the backdrop come from the platform instead of custom code. While it is
 * open the page behind is locked. Mouse devices zoom with the wheel around the
 * cursor; touch devices pinch with two fingers and pan with one finger inside
 * the preview, so the browser never zooms the page behind it.
 */
@Component({
  selector: 'app-image',
  templateUrl: './image.component.html',
  styleUrl: './image.component.css',
  imports: [NgTemplateOutlet, SkeletonComponent],
  host: {
    '[class.clickable]': 'preview()',
    '[style.aspect-ratio]': 'cssAspectRatio()',
  },
})
export class ImageComponent {
  readonly src = input.required<string>();
  readonly alt = input('');
  /** Whether clicking the image opens the full-size preview. */
  readonly preview = input(true);
  /** Open the preview automatically once the image has loaded. */
  readonly autoOpen = input(false);
  /** Object-fit treatment of the inline image. */
  readonly fit = input<ImageFit>('cover');
  /** Native loading strategy; lazy by default so long lists stay cheap. */
  readonly loading = input<'lazy' | 'eager'>('lazy');
  /** Accessible label of the preview trigger. */
  readonly label = input('Open image preview');
  /** Placeholder shown when the image fails or times out. */
  readonly placeholder = input('assets/img/camera.png');
  /** Max time to wait for the image before showing the placeholder; 0 disables. */
  readonly loadTimeoutMs = input(DEFAULT_LOAD_TIMEOUT_MS);

  protected readonly loadState = linkedSignal<string, ImageLoadState>({
    source: this.src,
    computation: () => 'loading',
  });
  protected readonly isLoading = computed(() => this.loadState() === 'loading');
  protected readonly isLoaded = computed(() => this.loadState() === 'loaded');
  protected readonly isError = computed(() => this.loadState() === 'error');

  /**
   * Aspect ratio from the image metadata. The two values are passed in the
   * order the API stores them (long side first), so they map straight to the
   * CSS `width / height` slot.
   *
   * When omitted, the ratio is measured from the loaded image, which lets a
   * gallery of mixed photos keep each photo's native proportion.
   */
  readonly aspectRatioHeight = input<number | null>(null);
  readonly aspectRatioWidth = input<number | null>(null);

  /** Natural size read from the decoded image, used when no ratio is given. */
  private readonly naturalRatio = signal<readonly [number, number] | null>(null);

  protected readonly cssAspectRatio = computed(() => {
    const height = this.aspectRatioHeight();
    const width = this.aspectRatioWidth();
    if (height && width) {
      return `${height} / ${width}`;
    }

    const natural = this.naturalRatio();
    if (natural) {
      return `${natural[0]} / ${natural[1]}`;
    }

    return '16 / 9';
  });

  protected onImageLoad(event: Event): void {
    this.clearLoadGuards();
    this.loadState.set('loaded');
    const image = event.target as HTMLImageElement;
    if (image.naturalWidth && image.naturalHeight) {
      this.naturalRatio.set([image.naturalWidth, image.naturalHeight]);
    }
  }

  protected onImageError(): void {
    this.clearLoadGuards();
    this.loadState.set('error');
  }

  /** Emitted after the preview modal is shown. */
  readonly previewOpened = output<void>();
  /** Emitted after the preview modal is closed (button, Escape or backdrop). */
  readonly previewClosed = output<void>();

  protected readonly isPreviewOpen = signal(false);
  /** Drives the fade-out while the dialog is still in the top layer. */
  protected readonly isClosing = signal(false);

  /** Wheel zoom level of the preview image. Touch devices never change it. */
  protected readonly zoom = signal(1);

  /** Screen offset of the image, produced by zoom anchoring and drag panning. */
  protected readonly panX = signal(0);
  protected readonly panY = signal(0);
  protected readonly isDragging = signal(false);

  private drag: {
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null = null;

  private readonly touchPointers = new Map<number, { x: number; y: number }>();
  private pinch: {
    startZoom: number;
    startPanX: number;
    startPanY: number;
    startDistance: number;
    startMidX: number;
    startMidY: number;
    layoutLeft: number;
    layoutTop: number;
    layoutWidth: number;
    layoutHeight: number;
  } | null = null;

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly host = inject(ElementRef<HTMLElement>);
  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  private loadTimer: ReturnType<typeof setTimeout> | null = null;
  private visibilityObserver: IntersectionObserver | null = null;
  private readonly destroyRef = inject(DestroyRef);

  private scrollLocked = false;
  private previousOverflow = '';
  private previousPaddingRight = '';

  constructor() {
    effect(() => {
      if (this.autoOpen() && this.preview() && this.loadState() === 'loaded') {
        untracked(() => this.openPreview());
      }
    });

    effect((onCleanup) => {
      const src = this.src();
      const timeoutMs = this.loadTimeoutMs();
      const loading = this.loading();

      this.clearLoadGuards();
      if (src && timeoutMs > 0) {
        if (loading === 'eager' || typeof IntersectionObserver === 'undefined') {
          this.startLoadTimer(timeoutMs);
        } else {
          this.observeVisibility(timeoutMs);
        }
      }

      onCleanup(() => this.clearLoadGuards());
    });

    this.destroyRef.onDestroy(() => {
      this.clearLoadGuards();
      this.clearCloseTimer();
      this.unlockBodyScroll();
    });
  }

  protected onTriggerClick(event: MouseEvent): void {
    // Images often sit inside interactive rows; the preview must not also
    // trigger the row's own click.
    event.stopPropagation();
    this.openPreview();
  }

  openPreview(): void {
    if (!this.preview() || this.isPreviewOpen() || this.loadState() !== 'loaded') {
      return;
    }

    const dialog = this.dialog()?.nativeElement;
    if (!dialog) {
      return;
    }

    this.clearCloseTimer();
    this.isClosing.set(false);
    this.resetZoom();

    if (typeof dialog.showModal === 'function') {
      try {
        dialog.showModal();
      } catch {
        // Environments without the modal API (for example jsdom) fall back to
        // the plain `open` attribute below.
      }
    }

    dialog.setAttribute('open', '');
    this.isPreviewOpen.set(true);
    this.lockBodyScroll();
    this.previewOpened.emit();
  }

  closePreview(): void {
    if (!this.isPreviewOpen()) {
      return;
    }

    this.isPreviewOpen.set(false);
    this.isClosing.set(true);
    this.previewClosed.emit();

    const dialog = this.dialog()?.nativeElement;
    if (!dialog) {
      this.isClosing.set(false);
      this.unlockBodyScroll();
      return;
    }

    // Keep the dialog mounted for the fade, then remove it from the top layer.
    this.closeTimer = setTimeout(
      () => {
        this.closeTimer = null;
        if (typeof dialog.close === 'function') {
          try {
            dialog.close();
          } catch {
            // No-op when the dialog was opened through the fallback attribute.
          }
        }
        dialog.removeAttribute('open');
        this.isClosing.set(false);
        this.resetZoom();
        this.unlockBodyScroll();
      },
      this.fadeDuration(),
    );
  }

  /** Intercepts Escape so the close goes through the fade instead of the
   *  browser hiding the dialog immediately. */
  protected onCancel(event: Event): void {
    event.preventDefault();
    this.closePreview();
  }

  /** Any click that is not on the image (or on projected preview controls)
   *  closes the preview. */
  protected onPreviewClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (target?.closest('.preview-image, .preview-extra, .preview-close')) {
      return;
    }

    this.closePreview();
  }

  /**
   * Mouse-wheel zoom around the cursor. The content fraction under the pointer
   * is preserved by moving `transform-origin` to that point, so the image
   * grows toward where the user is looking. Only pointer-fine devices are
   * handled; touch uses the pointer pinch handlers below instead.
   */
  protected onWheel(event: WheelEvent): void {
    if (!this.supportsWheelZoom()) {
      return;
    }

    event.preventDefault();

    const media = event.currentTarget as HTMLElement | null;
    if (!media) {
      return;
    }

    const factor = event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
    const next = clamp(this.zoom() * factor, 1, MAX_ZOOM);

    if (next === 1) {
      this.resetZoom();
      return;
    }

    this.zoomAt(next, event.clientX, event.clientY, media);
  }

  /**
   * Drag-to-pan while zoomed. Only the mouse is handled so touch keeps its
   * native gestures; pointer capture keeps the drag alive outside the image.
   */
  protected onPointerDown(event: PointerEvent): void {
    if (event.pointerType === 'touch') {
      this.onTouchPointerDown(event);
      return;
    }

    if (this.zoom() <= 1 || event.pointerType !== 'mouse' || event.button !== 0) {
      return;
    }

    event.preventDefault();
    this.isDragging.set(true);
    this.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: this.panX(),
      originY: this.panY(),
    };

    const media = event.currentTarget as HTMLElement | null;
    if (media && typeof media.setPointerCapture === 'function') {
      try {
        media.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is a progressive enhancement.
      }
    }
  }

  protected onPointerMove(event: PointerEvent): void {
    if (event.pointerType === 'touch') {
      this.onTouchPointerMove(event);
      return;
    }

    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }

    event.preventDefault();
    this.panX.set(round(drag.originX + (event.clientX - drag.startX)));
    this.panY.set(round(drag.originY + (event.clientY - drag.startY)));
  }

  protected onPointerUp(event: PointerEvent): void {
    if (event.pointerType === 'touch') {
      this.onTouchPointerUp(event);
      return;
    }

    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }

    const media = event.currentTarget as HTMLElement | null;
    if (media && typeof media.releasePointerCapture === 'function') {
      try {
        media.releasePointerCapture(event.pointerId);
      } catch {
        // Pointer capture is a progressive enhancement.
      }
    }

    this.drag = null;
    this.isDragging.set(false);
  }

  private onTouchPointerDown(event: PointerEvent): void {
    const media = event.currentTarget as HTMLElement | null;
    if (!media) {
      return;
    }

    event.preventDefault();
    this.touchPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.capturePointer(media, event.pointerId);

    if (this.touchPointers.size === 1) {
      if (this.zoom() > 1) {
        this.isDragging.set(true);
        this.drag = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          originX: this.panX(),
          originY: this.panY(),
        };
      }
      return;
    }

    if (this.touchPointers.size === 2) {
      this.drag = null;
      this.isDragging.set(false);
      const [first, second] = [...this.touchPointers.values()];
      if (!first || !second) {
        return;
      }
      const rect = media.getBoundingClientRect();
      const startZoom = this.zoom();
      this.pinch = {
        startZoom,
        startPanX: this.panX(),
        startPanY: this.panY(),
        startDistance: Math.hypot(first.x - second.x, first.y - second.y) || 1,
        startMidX: (first.x + second.x) / 2,
        startMidY: (first.y + second.y) / 2,
        layoutLeft: rect.left - this.panX(),
        layoutTop: rect.top - this.panY(),
        layoutWidth: rect.width / startZoom,
        layoutHeight: rect.height / startZoom,
      };
    }
  }

  private onTouchPointerMove(event: PointerEvent): void {
    const pointer = this.touchPointers.get(event.pointerId);
    if (!pointer) {
      return;
    }

    event.preventDefault();
    pointer.x = event.clientX;
    pointer.y = event.clientY;

    const pinch = this.pinch;
    if (pinch && this.touchPointers.size >= 2) {
      const [first, second] = [...this.touchPointers.values()];
      if (!first || !second) {
        return;
      }
      const distance = Math.hypot(first.x - second.x, first.y - second.y) || 1;
      const nextZoom = clamp(pinch.startZoom * (distance / pinch.startDistance), 1, MAX_ZOOM);
      const ratio = nextZoom / pinch.startZoom;
      this.zoom.set(nextZoom);
      this.panX.set(
        round(
          clamp(
            pinch.startMidX -
              pinch.layoutLeft -
              ratio * (pinch.startMidX - pinch.layoutLeft - pinch.startPanX),
            pinch.layoutWidth * (1 - nextZoom),
            0,
          ),
        ),
      );
      this.panY.set(
        round(
          clamp(
            pinch.startMidY -
              pinch.layoutTop -
              ratio * (pinch.startMidY - pinch.layoutTop - pinch.startPanY),
            pinch.layoutHeight * (1 - nextZoom),
            0,
          ),
        ),
      );
      return;
    }

    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }

    const media = event.currentTarget as HTMLElement | null;
    const rect = media?.getBoundingClientRect();
    const zoom = this.zoom();
    const width = rect ? rect.width / zoom : 0;
    const height = rect ? rect.height / zoom : 0;
    if (!width || !height) {
      return;
    }

    this.panX.set(
      round(clamp(drag.originX + (event.clientX - drag.startX), width * (1 - zoom), 0)),
    );
    this.panY.set(
      round(clamp(drag.originY + (event.clientY - drag.startY), height * (1 - zoom), 0)),
    );
  }

  private onTouchPointerUp(event: PointerEvent): void {
    if (!this.touchPointers.has(event.pointerId)) {
      return;
    }

    const media = event.currentTarget as HTMLElement | null;
    this.touchPointers.delete(event.pointerId);
    if (media) {
      this.releasePointer(media, event.pointerId);
    }

    if (this.touchPointers.size < 2) {
      this.pinch = null;
    }

    if (this.touchPointers.size === 1 && this.zoom() > 1) {
      const [remainingId, remaining] = [...this.touchPointers.entries()][0] ?? [];
      if (remainingId !== undefined && remaining) {
        this.drag = {
          pointerId: remainingId,
          startX: remaining.x,
          startY: remaining.y,
          originX: this.panX(),
          originY: this.panY(),
        };
        this.isDragging.set(true);
        return;
      }
    }

    if (this.touchPointers.size === 0) {
      this.drag = null;
      this.isDragging.set(false);
    }
  }

  private capturePointer(media: HTMLElement, pointerId: number): void {
    if (typeof media.setPointerCapture !== 'function') {
      return;
    }
    try {
      media.setPointerCapture(pointerId);
    } catch {
      // Pointer capture is a progressive enhancement.
    }
  }

  private releasePointer(media: HTMLElement, pointerId: number): void {
    if (typeof media.releasePointerCapture !== 'function') {
      return;
    }
    try {
      media.releasePointerCapture(pointerId);
    } catch {
      // Pointer capture is a progressive enhancement.
    }
  }

  /** Double click toggles: zooms around the cursor when at rest, and
   *  restores the original size when already zoomed. */
  protected onDoubleClick(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    if (this.zoom() > 1) {
      this.resetZoom();
      return;
    }

    // Keep touch's native double-tap zoom untouched.
    if (!this.supportsWheelZoom()) {
      return;
    }

    const media = event.currentTarget as HTMLElement | null;
    if (!media) {
      return;
    }

    this.zoomAt(DOUBLE_CLICK_ZOOM, event.clientX, event.clientY, media);
  }

  /** Native `close`, used when the dialog is dismissed by the platform. */
  protected onNativeClose(): void {
    this.clearCloseTimer();
    this.isClosing.set(false);
    this.resetZoom();
    this.unlockBodyScroll();
    this.onPreviewClosed();
  }

  private onPreviewClosed(): void {
    if (!this.isPreviewOpen()) {
      return;
    }

    this.isPreviewOpen.set(false);
    this.previewClosed.emit();
  }

  private supportsWheelZoom(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: fine)').matches
    );
  }

  private resetZoom(): void {
    this.zoom.set(1);
    this.panX.set(0);
    this.panY.set(0);
    this.drag = null;
    this.touchPointers.clear();
    this.pinch = null;
    this.isDragging.set(false);
  }

  /**
   * Scales to `nextScale` while keeping the image content under the pointer
   * fixed on screen. The transform is `translate(pan) scale(zoom)` with the
   * origin at the top-left, so the geometry is explicit: content point `c`
   * lands at `layout + pan + zoom * c`. Solving for `pan` keeps `c` under the
   * pointer, which is why it never drifts sideways while zooming.
   */
  private zoomAt(
    nextScale: number,
    clientX: number,
    clientY: number,
    media: HTMLElement,
  ): void {
    const rect = media.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }

    // Layout size (unaffected by the transform); the fallback covers
    // environments where offsetWidth is not laid out.
    const width = media.offsetWidth || rect.width / this.zoom();
    const height = media.offsetHeight || rect.height / this.zoom();

    const fractionX = clamp((clientX - rect.left) / rect.width, 0, 1);
    const fractionY = clamp((clientY - rect.top) / rect.height, 0, 1);
    const contentX = fractionX * width;
    const contentY = fractionY * height;

    // Unscaled layout origin of the image, recovered from the current offset.
    const layoutLeft = rect.left - this.panX();
    const layoutTop = rect.top - this.panY();

    this.panX.set(round(clientX - layoutLeft - nextScale * contentX));
    this.panY.set(round(clientY - layoutTop - nextScale * contentY));
    this.zoom.set(nextScale);
  }

  /** Blocks background clicks and wheel/touch scrolling while the modal is
   *  open, compensating for the scrollbar so the layout does not shift. */
  private lockBodyScroll(): void {
    if (this.scrollLocked || typeof document === 'undefined') {
      return;
    }

    const body = document.body;
    const scrollbar = Math.max(0, window.innerWidth - document.documentElement.clientWidth);

    this.previousOverflow = body.style.overflow;
    this.previousPaddingRight = body.style.paddingRight;
    body.style.overflow = 'hidden';
    if (scrollbar > 0) {
      body.style.paddingRight = `${scrollbar}px`;
    }

    this.scrollLocked = true;
  }

  private unlockBodyScroll(): void {
    if (!this.scrollLocked || typeof document === 'undefined') {
      return;
    }

    const body = document.body;
    body.style.overflow = this.previousOverflow;
    body.style.paddingRight = this.previousPaddingRight;
    this.scrollLocked = false;
  }

  private fadeDuration(): number {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return PREVIEW_FADE_MS;
    }

    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : PREVIEW_FADE_MS;
  }

  private clearCloseTimer(): void {
    if (this.closeTimer !== null) {
      clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }
  }

  private startLoadTimer(timeoutMs: number): void {
    this.clearLoadTimer();
    this.loadTimer = setTimeout(() => {
      this.loadTimer = null;
      if (this.loadState() === 'loading') {
        this.loadState.set('error');
      }
    }, timeoutMs);
  }

  private observeVisibility(timeoutMs: number): void {
    this.visibilityObserver = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          return;
        }
        this.disconnectObserver();
        this.startLoadTimer(timeoutMs);
      },
      { rootMargin: '200px' },
    );
    this.visibilityObserver.observe(this.host.nativeElement);
  }

  private clearLoadGuards(): void {
    this.clearLoadTimer();
    this.disconnectObserver();
  }

  private clearLoadTimer(): void {
    if (this.loadTimer !== null) {
      clearTimeout(this.loadTimer);
      this.loadTimer = null;
    }
  }

  private disconnectObserver(): void {
    this.visibilityObserver?.disconnect();
    this.visibilityObserver = null;
  }
}
