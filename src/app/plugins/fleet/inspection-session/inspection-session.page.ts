import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  CapsuleComponent,
  ImageComponent,
  InputFieldComponent,
  NavButtonComponent,
  PillComponent,
} from '../../../plugin-sdk';
import type { InspectionPerimeter, VanPageDto } from '../../../models/models';
import { FleetDataService } from '../fleet-data.service';
import { ReportDraftsDataService } from '../report-drafts/report-drafts-data.service';

type InspectionStep = 'scan' | 'capture' | 'preview' | 'details' | 'success';

interface PerimeterStep {
  id: InspectionPerimeter;
  label: string;
}

interface ShotState {
  status: 'queued' | 'uploading' | 'ready' | 'error';
  previewUrl: string;
  imageId?: string;
  error?: string;
  progress?: number;
}

/** Walk-around order: start on the left and move clockwise around the van. */
const PERIMETERS: readonly PerimeterStep[] = [
  { id: 'LEFT', label: 'Left' },
  { id: 'FRONT_LEFT', label: 'Front left' },
  { id: 'FRONT', label: 'Front' },
  { id: 'FRONT_RIGHT', label: 'Front right' },
  { id: 'RIGHT', label: 'Right' },
  { id: 'REAR_RIGHT', label: 'Rear right' },
  { id: 'REAR', label: 'Rear' },
  { id: 'REAR_LEFT', label: 'Rear left' },
];

interface NativeQrDetector {
  detect(source: CanvasImageSource): Promise<readonly { rawValue?: string }[]>;
}

interface NativeQrDetectorCtor {
  new (options?: { formats?: readonly string[] }): NativeQrDetector;
  getSupportedFormats?: () => Promise<readonly string[]>;
}

interface CameraTrackCapabilities extends MediaTrackCapabilities {
  focusMode?: string[];
  pointsOfInterest?: unknown;
}

type ZoomTarget = 'camera' | 'preview';

interface GesturePointer {
  x: number;
  y: number;
}

interface GestureSession {
  element: HTMLElement;
  pointers: Map<number, GesturePointer>;
  startZoom: number;
  startPanX: number;
  startPanY: number;
  startDistance: number;
  startCenterX: number;
  startCenterY: number;
  startX: number;
  startY: number;
  startedAt: number;
  moved: boolean;
}

const MAX_GESTURE_ZOOM = 4;
const TAP_SLOP = 8;
const BURST_FRAME_COUNT = 3;
const BURST_INTERVAL_MS = 50;
const SHARPNESS_MAX_EDGE = 320;

/**
 * Fast, camera-first inspection session.
 *
 * Scan the VIN QR, capture the eight mandatory perimeters in a walk-around
 * order, then finish. Photos upload while the next angle is captured.
 */
@Component({
  selector: 'app-inspection-session-page',
  imports: [
    CapsuleComponent,
    ImageComponent,
    InputFieldComponent,
    PillComponent,
    NavButtonComponent,
    ReactiveFormsModule,
  ],
  templateUrl: './inspection-session.page.html',
  styleUrl: './inspection-session.page.css',
})
export class InspectionSessionPage implements OnInit, OnDestroy {
  private readonly fleet = inject(FleetDataService);
  private readonly drafts = inject(ReportDraftsDataService);
  private readonly router = inject(Router);

  private readonly videoRef = viewChild<ElementRef<HTMLVideoElement>>('cameraVideo');
  private readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('cameraFileInput');

  readonly step = signal<InspectionStep>('scan');
  readonly vehicle = signal<VanPageDto | null>(null);
  readonly draftId = signal<string | null>(null);
  readonly draftTitle = signal('');
  readonly shots = signal<ReadonlyMap<InspectionPerimeter, ShotState>>(new Map());
  readonly currentIndex = signal(0);
  readonly vinControl = new FormControl('', { nonNullable: true });
  readonly notesControl = new FormControl('', { nonNullable: true });
  readonly error = signal<string | null>(null);
  readonly cameraError = signal<string | null>(null);
  readonly cameraReady = signal(false);
  readonly focusPoint = signal<{ x: number; y: number; key: number } | null>(null);
  readonly cameraZoom = signal(1);
  readonly cameraTransform = computed(() => {
    const zoom = this.cameraZoom();
    const x = this.cameraPanX();
    const y = this.cameraPanY();
    return zoom === 1 && x === 0 && y === 0 ? null : `translate(${x}px, ${y}px) scale(${zoom})`;
  });
  readonly cameraPanX = signal(0);
  readonly cameraPanY = signal(0);
  readonly previewZoom = signal(1);
  readonly previewPanX = signal(0);
  readonly previewPanY = signal(0);
  readonly resolvingVin = signal(false);
  readonly finishing = signal(false);
  readonly cancelling = signal(false);
  readonly capturing = signal(false);
  readonly scanStatus = signal('Point the camera at the VIN QR');
  readonly scanSuccess = signal<string | null>(null);
  readonly photoPreview = signal<{
    perimeter: InspectionPerimeter;
    label: string;
    index: number;
    previewUrl: string;
    file?: File;
    imageId?: string;
    owned: boolean;
    returnIndex: number;
    returnStep: 'capture' | 'details';
  } | null>(null);

  readonly perimeters = PERIMETERS;
  readonly currentPerimeter = computed(() => PERIMETERS[this.currentIndex()] ?? null);
  readonly currentShot = computed(() => {
    const perimeter = this.currentPerimeter();
    return perimeter ? (this.shots().get(perimeter.id) ?? null) : null;
  });
  readonly readyCount = computed(
    () => [...this.shots().values()].filter((shot) => shot.status === 'ready').length,
  );
  readonly allReady = computed(() => this.readyCount() === PERIMETERS.length);
  readonly uploadsPending = computed(() =>
    [...this.shots().values()].some(
      (shot) => shot.status === 'queued' || shot.status === 'uploading',
    ),
  );
  readonly canFinish = computed(
    () => this.allReady() && !this.uploadsPending() && !this.finishing(),
  );

  private mediaStream: MediaStream | null = null;
  private cameraRequest: Promise<void> | null = null;
  private qrTimer: ReturnType<typeof setInterval> | null = null;
  private detailsTimer: ReturnType<typeof setTimeout> | null = null;
  private scanConfirmTimer: ReturnType<typeof setTimeout> | null = null;
  private redirectTimer: ReturnType<typeof setTimeout> | null = null;
  private focusTimer: ReturnType<typeof setTimeout> | null = null;
  private focusPointTimer: ReturnType<typeof setTimeout> | null = null;
  private focusKey = 0;
  private focusRestarting = false;
  private cameraGesture: GestureSession | null = null;
  private previewGesture: GestureSession | null = null;
  private lastCameraStep: InspectionStep | null = null;
  private uploadChain: Promise<void> = Promise.resolve();
  private resumeAfterRetake: { index: number; step: 'capture' | 'details' } | null = null;
  private previousBodyOverflow = '';

  private readonly cameraEffect = effect(() => {
    const video = this.videoRef()?.nativeElement;
    const step = this.step();

    if (step !== this.lastCameraStep) {
      this.lastCameraStep = step;
      this.resetCameraZoom();
    }

    if (!video || step === 'preview' || step === 'details' || step === 'success') {
      this.stopCamera();
      return;
    }

    if (step === 'scan') {
      void this.attachCamera(video).then(() => {
        if (this.step() === 'scan') {
          void this.startQrScan(video);
        }
      });
    } else {
      void this.attachCamera(video);
      this.stopQrScan();
    }
  });

  ngOnInit(): void {
    this.previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }

  ngOnDestroy(): void {
    document.body.style.overflow = this.previousBodyOverflow;
    this.stopCamera();
    this.clearTimer(this.detailsTimer);
    this.clearTimer(this.scanConfirmTimer);
    this.clearTimer(this.redirectTimer);
    for (const shot of this.shots().values()) {
      URL.revokeObjectURL(shot.previewUrl);
    }
    const preview = this.photoPreview();
    if (preview?.owned) {
      URL.revokeObjectURL(preview.previewUrl);
    }
  }

  protected shotFor(perimeter: InspectionPerimeter): ShotState | null {
    return this.shots().get(perimeter) ?? null;
  }

  protected canCapture(): boolean {
    const shot = this.currentShot();
    return shot?.status !== 'queued' && shot?.status !== 'uploading';
  }

  protected chooseFile(): void {
    this.fileInputRef()?.nativeElement.click();
  }

  private focusCameraAt(clientX: number, clientY: number): void {
    const video = this.videoRef()?.nativeElement;
    const stage = video?.parentElement ?? video;
    const track = this.mediaStream?.getVideoTracks()[0];
    if (!video || !stage || !track || track.readyState !== 'live') {
      return;
    }

    const capabilities = track.getCapabilities?.() as CameraTrackCapabilities | undefined;
    const modes = capabilities?.focusMode ?? [];

    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }

    const nx = clampValue((clientX - rect.left) / rect.width, 0, 1);
    const ny = clampValue((clientY - rect.top) / rect.height, 0, 1);
    const key = ++this.focusKey;
    this.focusPoint.set({ x: nx * 100, y: ny * 100, key });
    this.clearTimer(this.focusPointTimer);
    this.focusPointTimer = setTimeout(() => {
      this.focusPointTimer = null;
      if (this.focusPoint()?.key === key) {
        this.focusPoint.set(null);
      }
    }, 900);

    const pointsOfInterest = capabilities?.pointsOfInterest ? [{ x: nx, y: ny }] : undefined;
    const tryFocus = async (mode: string): Promise<boolean> => {
      const candidates: Record<string, unknown>[] = [];
      if (pointsOfInterest) {
        candidates.push({ focusMode: mode, pointsOfInterest });
      }
      candidates.push({ focusMode: mode });
      for (const candidate of candidates) {
        try {
          await track.applyConstraints({
            advanced: [candidate] as unknown as MediaTrackConstraintSet[],
          });
          return true;
        } catch {
          // Try the next shape.
        }
        try {
          await track.applyConstraints(candidate as unknown as MediaTrackConstraints);
          return true;
        } catch {
          // Try the next shape.
        }
      }
      return false;
    };

    void (async () => {
      const focused = await tryFocus('single-shot');
      if (!focused) {
        if (!this.focusRestarting) {
          void this.restartCameraForFocus();
        }
        return;
      }
      this.clearTimer(this.focusTimer);
      this.focusTimer = setTimeout(() => {
        this.focusTimer = null;
        if (track.readyState === 'live') {
          void tryFocus('continuous');
        }
      }, 700);
    })();
  }

  private async restartCameraForFocus(): Promise<void> {
    const video = this.videoRef()?.nativeElement;
    const current = this.mediaStream;
    if (!video || !current || this.focusRestarting) {
      return;
    }
    this.focusRestarting = true;
    const deviceId = current.getVideoTracks()[0]?.getSettings().deviceId;
    for (const track of current.getTracks()) {
      track.stop();
    }
    this.mediaStream = null;
    video.srcObject = null;
    this.cameraReady.set(false);
    try {
      let stream: MediaStream;
      try {
        stream = await this.openCamera({
          ...(deviceId
            ? { deviceId: { exact: deviceId } }
            : { facingMode: { ideal: 'environment' } }),
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        });
      } catch {
        stream = await this.openCamera({
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        });
      }
      if (this.step() !== 'scan' && this.step() !== 'capture') {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return;
      }
      await this.enableContinuousFocus(stream);
      this.mediaStream = stream;
      video.srcObject = stream;
      video.setAttribute('playsinline', '');
      video.muted = true;
      await video.play();
      this.cameraError.set(null);
      this.cameraReady.set(true);
    } catch {
      this.cameraReady.set(false);
    } finally {
      this.focusRestarting = false;
    }
  }

  protected onGestureStart(kind: ZoomTarget, event: PointerEvent): void {
    const element = event.currentTarget as HTMLElement | null;
    if (!element) {
      return;
    }

    let gesture = this.gestureTarget(kind);
    if (!gesture || gesture.element !== element) {
      gesture = {
        element,
        pointers: new Map(),
        startZoom: 1,
        startPanX: 0,
        startPanY: 0,
        startDistance: 1,
        startCenterX: 0,
        startCenterY: 0,
        startX: event.clientX,
        startY: event.clientY,
        startedAt: Date.now(),
        moved: false,
      };
      this.setGestureTarget(kind, gesture);
    }

    gesture.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (typeof element.setPointerCapture === 'function') {
      try {
        element.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is a progressive enhancement.
      }
    }

    const state = this.zoomState(kind);
    gesture.startZoom = state.zoom;
    gesture.startPanX = state.panX;
    gesture.startPanY = state.panY;

    if (gesture.pointers.size === 1) {
      gesture.startX = event.clientX;
      gesture.startY = event.clientY;
      gesture.startedAt = Date.now();
      gesture.moved = false;
      return;
    }

    gesture.moved = true;
    this.capturePinch(gesture);
  }

  protected onGestureMove(kind: ZoomTarget, event: PointerEvent): void {
    const gesture = this.gestureTarget(kind);
    const pointer = gesture?.pointers.get(event.pointerId);
    if (!gesture || !pointer) {
      return;
    }

    if (
      gesture.pointers.size === 1 &&
      Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) > TAP_SLOP
    ) {
      gesture.moved = true;
    }
    gesture.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (gesture.pointers.size >= 2) {
      const [first, second] = [...gesture.pointers.values()];
      if (!first || !second) {
        return;
      }
      const distance = Math.hypot(first.x - second.x, first.y - second.y) || 1;
      const rect = gesture.element.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return;
      }
      const midX = (first.x + second.x) / 2 - rect.left - rect.width / 2;
      const midY = (first.y + second.y) / 2 - rect.top - rect.height / 2;
      const nextZoom = clampValue(
        gesture.startZoom * (distance / gesture.startDistance),
        1,
        MAX_GESTURE_ZOOM,
      );
      const ratio = nextZoom / gesture.startZoom;
      const pan = this.clampPan(
        rect,
        nextZoom,
        midX - ratio * (gesture.startCenterX - gesture.startPanX),
        midY - ratio * (gesture.startCenterY - gesture.startPanY),
      );
      this.setZoomState(kind, nextZoom, pan.x, pan.y);
      return;
    }

    const state = this.zoomState(kind);
    if (!gesture.moved || state.zoom <= 1) {
      return;
    }
    const rect = gesture.element.getBoundingClientRect();
    const pan = this.clampPan(
      rect,
      state.zoom,
      gesture.startPanX + event.clientX - gesture.startX,
      gesture.startPanY + event.clientY - gesture.startY,
    );
    this.setZoomState(kind, state.zoom, pan.x, pan.y);
  }

  protected onGestureEnd(kind: ZoomTarget, event: PointerEvent): void {
    this.finishGesture(kind, event, true);
  }

  protected onGestureCancel(kind: ZoomTarget, event: PointerEvent): void {
    this.finishGesture(kind, event, false);
  }

  protected submitManualVin(event: Event): void {
    event.preventDefault();
    void this.useVin(this.vinControl.value);
  }

  protected submitVin(): void {
    void this.useVin(this.vinControl.value);
  }

  protected async capture(): Promise<void> {
    if (this.step() !== 'capture' || this.finishing() || !this.canCapture() || this.capturing()) {
      return;
    }

    const perimeter = this.currentPerimeter();
    const video = this.videoRef()?.nativeElement;
    if (!perimeter || !video) {
      return;
    }
    if (!this.cameraReady()) {
      this.error.set('Camera is not ready. Choose a photo instead.');
      return;
    }
    if (!video.videoWidth || !video.videoHeight) {
      this.error.set('Camera is still starting. Try again in a moment.');
      return;
    }

    this.capturing.set(true);
    try {
      const stage = video.parentElement ?? video;
      const stageRect = stage.getBoundingClientRect();
      const sourceW = video.videoWidth;
      const sourceH = video.videoHeight;
      const stageW = stageRect.width || video.clientWidth || sourceW;
      const stageH = stageRect.height || video.clientHeight || sourceH;
      const coverScale = Math.max(stageW / sourceW, stageH / sourceH);
      const visibleW = stageW / coverScale;
      const visibleH = stageH / coverScale;
      const zoom = this.cameraZoom();
      const cropW = visibleW / zoom;
      const cropH = visibleH / zoom;
      const centerX = sourceW / 2 - this.cameraPanX() / (coverScale * zoom);
      const centerY = sourceH / 2 - this.cameraPanY() / (coverScale * zoom);
      const sx = clampValue(centerX - cropW / 2, 0, Math.max(0, sourceW - cropW));
      const sy = clampValue(centerY - cropH / 2, 0, Math.max(0, sourceH - cropH));
      const outputScale = Math.min(1, 1920 / Math.max(cropW, cropH));
      const canvasWidth = Math.max(1, Math.round(cropW * outputScale));
      const canvasHeight = Math.max(1, Math.round(cropH * outputScale));
      const frames: HTMLCanvasElement[] = [];
      for (let index = 0; index < BURST_FRAME_COUNT; index++) {
        const frame = this.grabFrame(video, sx, sy, cropW, cropH, canvasWidth, canvasHeight);
        if (!frame) {
          this.error.set('Could not capture the photo.');
          return;
        }
        frames.push(frame);
        if (index < BURST_FRAME_COUNT - 1) {
          await new Promise((resolve) => setTimeout(resolve, BURST_INTERVAL_MS));
        }
      }
      if (this.step() !== 'capture') {
        return;
      }
      let best = frames[0];
      if (!best) {
        this.error.set('Could not capture the photo.');
        return;
      }
      let bestScore = -1;
      for (const frame of frames) {
        const score = this.sharpnessScore(frame);
        if (score > bestScore) {
          bestScore = score;
          best = frame;
        }
      }
      for (const frame of frames) {
        if (frame !== best) {
          frame.width = 0;
          frame.height = 0;
        }
      }
      const context = best.getContext('2d');
      if (!context) {
        this.error.set('Could not capture the photo.');
        return;
      }
      this.enhanceCapture(best, context);
      const blob = await new Promise<Blob | null>((resolve) =>
        best.toBlob(resolve, 'image/jpeg', 0.91),
      );
      if (!blob) {
        this.error.set('Could not capture the photo.');
        return;
      }
      this.showPreview(
        perimeter.id,
        new File([blob], `inspection-${perimeter.id.toLowerCase()}.jpg`, {
          type: 'image/jpeg',
        }),
      );
    } finally {
      this.capturing.set(false);
    }
  }

  private grabFrame(
    video: HTMLVideoElement,
    sx: number,
    sy: number,
    cropW: number,
    cropH: number,
    width: number,
    height: number,
  ): HTMLCanvasElement | null {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      return null;
    }
    context.drawImage(video, sx, sy, cropW, cropH, 0, 0, width, height);
    return canvas;
  }

  private sharpnessScore(canvas: HTMLCanvasElement): number {
    const scale = Math.min(1, SHARPNESS_MAX_EDGE / Math.max(canvas.width, canvas.height));
    const width = Math.max(8, Math.round(canvas.width * scale));
    const height = Math.max(8, Math.round(canvas.height * scale));
    const small = document.createElement('canvas');
    small.width = width;
    small.height = height;
    const context = small.getContext('2d', { willReadFrequently: true });
    if (!context) {
      return 0;
    }
    context.drawImage(canvas, 0, 0, width, height);
    let data: Uint8ClampedArray;
    try {
      data = context.getImageData(0, 0, width, height).data;
    } catch {
      return 0;
    }
    const gray = new Float32Array(width * height);
    for (let i = 0, g = 0; i < data.length; i += 4, g++) {
      gray[g] = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    }
    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const i = row + x;
        const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - width] - gray[i + width];
        sum += lap;
        sumSq += lap * lap;
        count++;
      }
    }
    if (!count) {
      return 0;
    }
    const mean = sum / count;
    return sumSq / count - mean * mean;
  }

  private enhanceCapture(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D): void {
    const { width, height } = canvas;
    if (!width || !height) {
      return;
    }
    let image: ImageData;
    try {
      image = context.getImageData(0, 0, width, height);
    } catch {
      return;
    }
    const src = image.data;
    const pixels = width * height;
    const lumHist = new Uint32Array(256);
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;

    for (let i = 0; i < src.length; i += 4) {
      const r = src[i];
      const g = src[i + 1];
      const b = src[i + 2];
      sumR += r;
      sumG += g;
      sumB += b;
      lumHist[Math.min(255, (r * 77 + g * 150 + b * 29) >> 8)]++;
    }

    const avg = (sumR + sumG + sumB) / (pixels * 3) || 1;
    const gains = [sumR, sumG, sumB].map((sum) => {
      const channelAvg = sum / pixels || 1;
      const gain = clampValue(avg / channelAvg, 0.75, 1.25);
      return 1 + (gain - 1) * 0.6;
    });
    let lo = 0;
    let hi = 255;
    let cumulative = 0;
    const lowCut = pixels * 0.01;
    for (let v = 0; v < 256; v++) {
      cumulative += lumHist[v];
      if (cumulative >= lowCut) {
        lo = v;
        break;
      }
    }
    cumulative = 0;
    const highCut = pixels * 0.99;
    for (let v = 0; v < 256; v++) {
      cumulative += lumHist[v];
      if (cumulative >= highCut) {
        hi = v;
        break;
      }
    }
    const span = hi - lo;
    const levelsScale = span >= 24 ? Math.min(1.5, 255 / span) : 1;
    const applyLevels = span >= 24;

    for (let i = 0; i < src.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        let v = src[i + c] * gains[c];
        if (applyLevels) {
          v = (v - lo) * levelsScale;
        }
        src[i + c] = clampValue(v, 0, 255);
      }
    }

    const temp = new Uint8ClampedArray(src.length);
    const blur1 = new Uint8ClampedArray(src.length);
    const blur2 = new Uint8ClampedArray(src.length);

    for (let y = 0; y < height; y++) {
      const row = y * width * 4;
      for (let x = 0; x < width; x++) {
        const i = row + x * 4;
        const l = row + Math.max(0, x - 1) * 4;
        const r = row + Math.min(width - 1, x + 1) * 4;
        temp[i] = (src[l] + src[i] * 2 + src[r]) >> 2;
        temp[i + 1] = (src[l + 1] + src[i + 1] * 2 + src[r + 1]) >> 2;
        temp[i + 2] = (src[l + 2] + src[i + 2] * 2 + src[r + 2]) >> 2;
        temp[i + 3] = src[i + 3];
      }
    }
    for (let y = 0; y < height; y++) {
      const row = y * width * 4;
      const up = Math.max(0, y - 1) * width * 4;
      const down = Math.min(height - 1, y + 1) * width * 4;
      for (let x = 0; x < width; x++) {
        const i = row + x * 4;
        const u = up + x * 4;
        const d = down + x * 4;
        blur1[i] = (temp[u] + temp[i] * 2 + temp[d]) >> 2;
        blur1[i + 1] = (temp[u + 1] + temp[i + 1] * 2 + temp[d + 1]) >> 2;
        blur1[i + 2] = (temp[u + 2] + temp[i + 2] * 2 + temp[d + 2]) >> 2;
        blur1[i + 3] = src[i + 3];
      }
    }

    for (let y = 0; y < height; y++) {
      const row = y * width * 4;
      for (let x = 0; x < width; x++) {
        const i = row + x * 4;
        const x0 = Math.max(0, x - 2) * 4;
        const x1 = Math.max(0, x - 1) * 4;
        const x3 = Math.min(width - 1, x + 1) * 4;
        const x4 = Math.min(width - 1, x + 2) * 4;
        for (let c = 0; c < 3; c++) {
          temp[i + c] =
            (src[row + x0 + c] +
              2 * src[row + x1 + c] +
              3 * src[i + c] +
              2 * src[row + x3 + c] +
              src[row + x4 + c]) /
            9;
        }
        temp[i + 3] = src[i + 3];
      }
    }
    for (let y = 0; y < height; y++) {
      const row = y * width * 4;
      const y0 = Math.max(0, y - 2) * width * 4;
      const y1 = Math.max(0, y - 1) * width * 4;
      const y3 = Math.min(height - 1, y + 1) * width * 4;
      const y4 = Math.min(height - 1, y + 2) * width * 4;
      for (let x = 0; x < width; x++) {
        const i = row + x * 4;
        const col = x * 4;
        for (let c = 0; c < 3; c++) {
          blur2[i + c] =
            (temp[y0 + col + c] +
              2 * temp[y1 + col + c] +
              3 * temp[row + col + c] +
              2 * temp[y3 + col + c] +
              temp[y4 + col + c]) /
            9;
        }
        blur2[i + 3] = src[i + 3];
      }
    }

    const smallAmount = 0.4;
    const smallThreshold = 2;
    const largeAmount = 0.22;
    const largeThreshold = 3;
    const saturation = 1.04;
    const sharpen = (value: number, small: number, large: number): number => {
      const ds = value - small;
      const dl = value - large;
      let out = value;
      if (Math.abs(ds) >= smallThreshold) {
        out += clampValue(ds, -30, 30) * smallAmount;
      }
      if (Math.abs(dl) >= largeThreshold) {
        out += clampValue(dl, -24, 24) * largeAmount;
      }
      return out;
    };

    for (let i = 0; i < src.length; i += 4) {
      let r = src[i];
      let g = src[i + 1];
      let b = src[i + 2];
      const b1r = blur1[i];
      const b1g = blur1[i + 1];
      const b1b = blur1[i + 2];
      if (Math.abs(r - b1r) < 12 && Math.abs(g - b1g) < 12 && Math.abs(b - b1b) < 12) {
        r = r * 0.7 + b1r * 0.3;
        g = g * 0.7 + b1g * 0.3;
        b = b * 0.7 + b1b * 0.3;
      }
      r = sharpen(r, b1r, blur2[i]);
      g = sharpen(g, b1g, blur2[i + 1]);
      b = sharpen(b, b1b, blur2[i + 2]);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      src[i] = luma + (r - luma) * saturation;
      src[i + 1] = luma + (g - luma) * saturation;
      src[i + 2] = luma + (b - luma) * saturation;
    }
    context.putImageData(image, 0, 0);
  }

  protected captureFromFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const perimeter = this.currentPerimeter();
    if (file && perimeter && this.canCapture()) {
      this.showPreview(perimeter.id, file);
    }
  }

  protected requestRetake(index: number): void {
    const perimeter = PERIMETERS[index];
    const shot = perimeter ? this.shots().get(perimeter.id) : null;
    if (!perimeter || shot?.status === 'queued' || shot?.status === 'uploading') {
      return;
    }
    if (shot?.status === 'ready') {
      this.resetPreviewZoom();
      this.photoPreview.set({
        perimeter: perimeter.id,
        label: perimeter.label,
        index,
        previewUrl: shot.previewUrl,
        imageId: shot.imageId,
        owned: false,
        returnIndex: this.currentIndex(),
        returnStep: this.step() === 'details' ? 'details' : 'capture',
      });
      this.step.set('preview');
      return;
    }
    this.startRetake(index);
  }

  private startRetake(index: number): void {
    this.resumeAfterRetake = null;
    this.error.set(null);
    this.resetCameraZoom();
    this.currentIndex.set(index);
    this.step.set('capture');
  }

  protected async finish(): Promise<void> {
    if (this.finishing()) {
      return;
    }

    this.finishing.set(true);
    this.error.set(null);

    try {
      await this.uploadChain;

      const missing = PERIMETERS.filter(
        (perimeter) => this.shots().get(perimeter.id)?.status !== 'ready',
      );
      if (missing.length > 0) {
        this.error.set('Wait for all photos to finish uploading.');
        this.step.set('capture');
        this.currentIndex.set(PERIMETERS.indexOf(missing[0]!));
        return;
      }

      const draftId = this.draftId();
      const vehicle = this.vehicle();
      if (!draftId || !vehicle) {
        throw new Error('The inspection draft is not ready.');
      }

      await firstValueFrom(
        this.drafts.updateDraft('inspection', draftId, {
          title: this.draftTitle(),
          description: this.notesControl.value.trim() || undefined,
          status: 'Completed',
        }),
      );
      await firstValueFrom(this.drafts.createFromDraft('inspection', draftId));

      this.step.set('success');
      this.redirectTimer = setTimeout(() => {
        void this.openVehicle();
      }, 1600);
    } catch (error) {
      this.error.set(this.errorText(error));
    } finally {
      this.finishing.set(false);
    }
  }

  protected async cancel(): Promise<void> {
    if (this.cancelling()) {
      return;
    }
    this.cancelling.set(true);
    this.error.set(null);
    const draftId = this.draftId();
    try {
      await this.uploadChain;
      if (draftId) {
        await firstValueFrom(this.drafts.deleteDraft('inspection', draftId));
      }
      this.exit();
    } catch (error) {
      this.error.set(this.errorText(error));
    } finally {
      this.cancelling.set(false);
    }
  }

  protected openVehicle(): void {
    this.clearTimer(this.redirectTimer);
    const vehicle = this.vehicle();
    if (!vehicle) {
      void this.router.navigate(['/plugins', 'fleet']);
      return;
    }
    void this.router.navigate(['/plugins', 'fleet', 'vehicle', vehicle.id], {
      queryParams: { history: 'inspections' },
    });
  }

  protected exit(): void {
    this.clearTimer(this.redirectTimer);
    void this.router.navigate(['/plugins', 'fleet']);
  }

  protected errorText(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = (error.error as { message?: unknown } | null)?.message;
      if (typeof message === 'string' && message.trim()) {
        return message;
      }
      return error.message;
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'The inspection could not be saved. Check that the backend is running.';
  }

  private async useVin(rawVin: string): Promise<void> {
    if (this.resolvingVin()) {
      return;
    }
    this.clearTimer(this.scanConfirmTimer);
    this.scanConfirmTimer = null;

    const vin = normalizeVin(rawVin);
    if (!vin) {
      this.error.set('Enter the VIN printed on the vehicle.');
      return;
    }

    this.resolvingVin.set(true);
    this.error.set(null);
    this.scanStatus.set('Looking up VIN…');
    this.stopQrScan();

    try {
      const vehicle = await this.findVehicle(vin);
      if (!vehicle) {
        this.error.set(`No vehicle found for VIN ${vin}.`);
        this.scanSuccess.set(null);
        this.scanStatus.set('Point the camera at the VIN QR');
        this.resumeQrScan();
        return;
      }

      const title = `Inspection ${vehicle.licensePlate} ${currentDate()}`;
      const draft = await firstValueFrom(
        this.drafts.createDraft('inspection', {
          vehicleId: vehicle.id,
          title,
          status: 'InProgress',
        }),
      );

      this.vehicle.set(vehicle);
      this.draftTitle.set(title);
      this.draftId.set(draft.id);
      this.shots.set(new Map());
      this.currentIndex.set(0);
      this.scanSuccess.set(null);
      this.step.set('capture');
    } catch (error) {
      this.error.set(this.errorText(error));
      this.scanSuccess.set(null);
      this.scanStatus.set('Point the camera at the VIN QR');
      this.resumeQrScan();
    } finally {
      this.resolvingVin.set(false);
    }
  }

  private async findVehicle(vin: string): Promise<VanPageDto | null> {
    try {
      return await firstValueFrom(this.fleet.getVanPageByVin(vin));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        return null;
      }
      throw error;
    }
  }

  protected retakePreview(): void {
    const preview = this.photoPreview();
    if (!preview) {
      return;
    }
    this.resetPreviewZoom();
    this.photoPreview.set(null);
    if (preview.owned) {
      URL.revokeObjectURL(preview.previewUrl);
    }

    const index = PERIMETERS.findIndex((item) => item.id === preview.perimeter);
    this.resumeAfterRetake = preview.file
      ? null
      : {
          index: preview.returnIndex,
          step: preview.returnStep,
        };
    this.error.set(null);
    this.currentIndex.set(index);
    this.step.set('capture');
  }

  protected confirmPreview(): void {
    const preview = this.photoPreview();
    if (!preview) {
      return;
    }
    this.resetPreviewZoom();
    this.photoPreview.set(null);

    if (!preview.file) {
      this.currentIndex.set(preview.returnIndex);
      this.step.set(preview.returnStep);
      return;
    }

    if (preview.owned) {
      URL.revokeObjectURL(preview.previewUrl);
    }
    this.step.set('capture');
    this.acceptPhoto(preview.perimeter, preview.file);
  }

  private showPreview(perimeter: InspectionPerimeter, file: File): void {
    this.resetCameraZoom();
    this.resetPreviewZoom();
    const previous = this.photoPreview();
    if (previous?.owned) {
      URL.revokeObjectURL(previous.previewUrl);
    }
    this.photoPreview.set({
      perimeter,
      label: perimeterLabel(perimeter),
      index: this.currentIndex(),
      file,
      previewUrl: URL.createObjectURL(file),
      owned: true,
      returnIndex: this.currentIndex(),
      returnStep: 'capture',
    });
    this.error.set(null);
    this.step.set('preview');
  }

  private acceptPhoto(perimeter: InspectionPerimeter, file: File): void {
    const draftId = this.draftId();
    if (!draftId) {
      this.error.set('The inspection draft is not ready.');
      return;
    }

    const previous = this.shots().get(perimeter);
    if (previous?.previewUrl) {
      URL.revokeObjectURL(previous.previewUrl);
    }

    const previewUrl = URL.createObjectURL(file);
    this.shots.update((current) =>
      new Map(current).set(perimeter, {
        status: 'queued',
        previewUrl,
        imageId: previous?.imageId,
        progress: 0,
      }),
    );

    this.error.set(null);
    this.enqueueUpload(perimeter, file, previewUrl, previous?.imageId);
  }

  private advanceAfterCapture(perimeter: InspectionPerimeter): void {
    const position = PERIMETERS.findIndex((item) => item.id === perimeter);
    if (position < 0) {
      return;
    }

    const next = Math.min(position + 1, PERIMETERS.length - 1);
    this.currentIndex.set(next);

    if (position === PERIMETERS.length - 1) {
      this.clearTimer(this.detailsTimer);
      this.detailsTimer = setTimeout(() => {
        if (this.step() === 'capture') {
          this.step.set('details');
        }
      }, 450);
    }
  }

  private enqueueUpload(
    perimeter: InspectionPerimeter,
    file: File,
    previewUrl: string,
    previousImageId?: string,
  ): void {
    this.uploadChain = this.uploadChain.then(async () => {
      const draftId = this.draftId();
      if (!draftId) {
        return;
      }

      try {
        if (previousImageId) {
          await firstValueFrom(
            this.drafts.deleteDraftImage('inspection', draftId, previousImageId),
          );
        }

        const live = this.shots().get(perimeter);
        if (live?.previewUrl === previewUrl) {
          this.updateShot(perimeter, {
            ...live,
            status: 'uploading',
            progress: 0,
          });
        }

        const image = await firstValueFrom(
          this.drafts.uploadDraftImage('inspection', draftId, file, perimeter, (percent) => {
            const uploading = this.shots().get(perimeter);
            if (uploading?.previewUrl === previewUrl) {
              this.updateShot(perimeter, {
                ...uploading,
                status: 'uploading',
                progress: percent,
              });
            }
          }),
        );

        const current = this.shots().get(perimeter);
        if (current?.previewUrl !== previewUrl) {
          await firstValueFrom(this.drafts.deleteDraftImage('inspection', draftId, image.id)).catch(
            () => undefined,
          );
          return;
        }

        this.updateShot(perimeter, {
          status: 'ready',
          previewUrl,
          imageId: image.id,
          progress: 100,
        });
        if (this.resumeAfterRetake) {
          const resume = this.resumeAfterRetake;
          this.resumeAfterRetake = null;
          this.currentIndex.set(resume.index);
          this.step.set(resume.step);
        } else if (
          this.step() === 'capture' &&
          this.currentPerimeter()?.id === perimeter &&
          !this.finishing()
        ) {
          this.advanceAfterCapture(perimeter);
        }
      } catch (error) {
        const current = this.shots().get(perimeter);
        if (current?.previewUrl === previewUrl) {
          this.updateShot(perimeter, {
            ...current,
            status: 'error',
            imageId: undefined,
            error: this.errorText(error),
          });
        }
        this.error.set(`Photo upload failed for ${perimeterLabel(perimeter)}.`);
      }
    });
  }

  private updateShot(perimeter: InspectionPerimeter, shot: ShotState): void {
    this.shots.update((current) => new Map(current).set(perimeter, shot));
  }

  private async attachCamera(video: HTMLVideoElement): Promise<void> {
    if (this.mediaStream && video.srcObject === this.mediaStream) {
      this.cameraReady.set(true);
      return;
    }
    if (this.cameraRequest) {
      return this.cameraRequest;
    }

    this.cameraRequest = (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera is not supported in this browser.');
        }
        let stream = await this.openCamera({
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        });
        stream = await this.selectMainBackCamera(stream);
        await this.enableContinuousFocus(stream);
        this.mediaStream = stream;
        video.srcObject = stream;
        video.setAttribute('playsinline', '');
        video.muted = true;
        await video.play();
        this.cameraError.set(null);
        this.cameraReady.set(true);
      } catch {
        this.cameraReady.set(false);
        this.cameraError.set(
          'Camera unavailable. Enter the VIN manually and choose photos from the device.',
        );
      }
    })().finally(() => {
      this.cameraRequest = null;
    });

    return this.cameraRequest;
  }

  private openCamera(constraints: MediaTrackConstraints): Promise<MediaStream> {
    return navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
  }

  private async selectMainBackCamera(stream: MediaStream): Promise<MediaStream> {
    const currentId = stream.getVideoTracks()[0]?.getSettings().deviceId;
    let devices: MediaDeviceInfo[];
    try {
      devices = await navigator.mediaDevices.enumerateDevices();
    } catch {
      return stream;
    }

    const cameras = devices.filter(
      (device) => device.kind === 'videoinput' && Boolean(device.deviceId),
    );
    if (cameras.length === 0) {
      return stream;
    }

    const front = /(front|face|user|selfie)/i;
    const avoid =
      /(ultra[\s_-]?wide|ultrawide|0[.,]5|fisheye|macro|depth|telephoto|tele(?!\w)|lidar|infrared|\bir\b)/i;
    const preferredLabel = /(wide|main|standard|back|rear|environment)/i;
    const nonFront = cameras.filter((device) => !front.test(device.label));
    const pool = nonFront.length > 0 ? nonFront : cameras;
    const mainCandidates = pool.filter((device) => !avoid.test(device.label));
    const preferred =
      mainCandidates.find((device) => preferredLabel.test(device.label)) ??
      mainCandidates[0] ??
      pool[0];

    if (!preferred || preferred.deviceId === currentId) {
      return stream;
    }

    try {
      const switched = await this.openCamera({
        deviceId: { exact: preferred.deviceId },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      });
      for (const track of stream.getTracks()) {
        track.stop();
      }
      return switched;
    } catch {
      return stream;
    }
  }

  private async enableContinuousFocus(stream: MediaStream): Promise<void> {
    const track = stream.getVideoTracks()[0];
    const capabilities = track?.getCapabilities?.() as CameraTrackCapabilities | undefined;
    if (!track || !capabilities?.focusMode?.includes('continuous')) {
      return;
    }
    try {
      await track.applyConstraints({
        advanced: [{ focusMode: 'continuous' }] as unknown as MediaTrackConstraintSet[],
      });
    } catch {
      // Ignore devices that advertise but reject focus constraints.
    }
  }

  private async startQrScan(video: HTMLVideoElement): Promise<void> {
    if (this.qrTimer || !this.mediaStream) {
      return;
    }

    let nativeDetector = await createNativeQrDetector();
    let jsQRModule: typeof import('jsqr').default | null = null;
    const loadDecoder = async (): Promise<typeof import('jsqr').default | null> => {
      if (!jsQRModule) {
        try {
          jsQRModule = (await import('jsqr')).default;
        } catch {
          return null;
        }
      }
      return jsQRModule;
    };

    if (!nativeDetector && !(await loadDecoder())) {
      return;
    }

    if (this.qrTimer) {
      return;
    }

    if (this.step() !== 'scan') {
      return;
    }

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      return;
    }

    let busy = false;
    this.scanSuccess.set(null);
    this.scanStatus.set('Scanning VIN…');
    this.qrTimer = setInterval(() => {
      if (busy) {
        return;
      }
      if (this.step() !== 'scan' || this.vehicle()) {
        this.stopQrScan();
        return;
      }
      if (video.readyState < 2 || !video.videoWidth) {
        return;
      }

      busy = true;
      void (async () => {
        try {
          let data: string | undefined;
          if (nativeDetector) {
            try {
              const codes = await nativeDetector.detect(video);
              data = codes.find((code) => code.rawValue)?.rawValue;
            } catch {
              nativeDetector = null;
            }
          }
          if (!data && !nativeDetector) {
            const jsQR = await loadDecoder();
            if (!jsQR) {
              return;
            }
            const scale = Math.min(1, 640 / video.videoWidth);
            canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
            canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const image = context.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(image.data, image.width, image.height, {
              inversionAttempts: 'dontInvert',
            });
            data = code?.data;
          }
          if (data && this.step() === 'scan' && !this.vehicle()) {
            this.stopQrScan();
            this.confirmQrScan(data);
          }
        } finally {
          busy = false;
        }
      })();
    }, 250);
  }

  private confirmQrScan(rawVin: string): void {
    const vin = normalizeVin(rawVin);
    if (!vin) {
      this.resumeQrScan();
      return;
    }
    this.scanSuccess.set(vin);
    this.scanStatus.set('VIN scanned');
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(80);
    }
    this.clearTimer(this.scanConfirmTimer);
    this.scanConfirmTimer = setTimeout(() => {
      this.scanConfirmTimer = null;
      void this.useVin(vin);
    }, 700);
  }

  private resumeQrScan(): void {
    if (this.step() !== 'scan') {
      return;
    }
    const video = this.videoRef()?.nativeElement;
    if (video && this.mediaStream) {
      void this.startQrScan(video);
    }
  }

  private stopQrScan(): void {
    if (this.qrTimer) {
      clearInterval(this.qrTimer);
      this.qrTimer = null;
    }
  }

  private stopCamera(): void {
    this.stopQrScan();
    this.resetCameraZoom();
    this.clearTimer(this.focusTimer);
    this.focusTimer = null;
    this.clearTimer(this.focusPointTimer);
    this.focusPointTimer = null;
    this.focusPoint.set(null);
    for (const track of this.mediaStream?.getTracks() ?? []) {
      track.stop();
    }
    this.mediaStream = null;
    const video = this.videoRef()?.nativeElement;
    if (video) {
      video.srcObject = null;
    }
    this.cameraReady.set(false);
  }

  private gestureTarget(kind: ZoomTarget): GestureSession | null {
    return kind === 'camera' ? this.cameraGesture : this.previewGesture;
  }

  private setGestureTarget(kind: ZoomTarget, gesture: GestureSession | null): void {
    if (kind === 'camera') {
      this.cameraGesture = gesture;
    } else {
      this.previewGesture = gesture;
    }
  }

  private zoomState(kind: ZoomTarget): { zoom: number; panX: number; panY: number } {
    return kind === 'camera'
      ? { zoom: this.cameraZoom(), panX: this.cameraPanX(), panY: this.cameraPanY() }
      : { zoom: this.previewZoom(), panX: this.previewPanX(), panY: this.previewPanY() };
  }

  private setZoomState(kind: ZoomTarget, zoom: number, panX: number, panY: number): void {
    if (kind === 'camera') {
      this.cameraZoom.set(zoom);
      this.cameraPanX.set(panX);
      this.cameraPanY.set(panY);
    } else {
      this.previewZoom.set(zoom);
      this.previewPanX.set(panX);
      this.previewPanY.set(panY);
    }
  }

  private resetCameraZoom(): void {
    this.cameraGesture = null;
    this.cameraZoom.set(1);
    this.cameraPanX.set(0);
    this.cameraPanY.set(0);
  }

  private resetPreviewZoom(): void {
    this.previewGesture = null;
    this.previewZoom.set(1);
    this.previewPanX.set(0);
    this.previewPanY.set(0);
  }

  private capturePinch(gesture: GestureSession): void {
    const [first, second] = [...gesture.pointers.values()];
    if (!first || !second) {
      return;
    }
    const rect = gesture.element.getBoundingClientRect();
    gesture.startDistance = Math.hypot(first.x - second.x, first.y - second.y) || 1;
    gesture.startCenterX = (first.x + second.x) / 2 - rect.left - rect.width / 2;
    gesture.startCenterY = (first.y + second.y) / 2 - rect.top - rect.height / 2;
  }

  private clampPan(
    rect: DOMRect,
    zoom: number,
    panX: number,
    panY: number,
  ): { x: number; y: number } {
    const maxX = Math.max(0, (rect.width * (zoom - 1)) / 2);
    const maxY = Math.max(0, (rect.height * (zoom - 1)) / 2);
    return {
      x: clampValue(panX, -maxX, maxX),
      y: clampValue(panY, -maxY, maxY),
    };
  }

  private finishGesture(kind: ZoomTarget, event: PointerEvent, allowTap: boolean): void {
    const gesture = this.gestureTarget(kind);
    if (!gesture || !gesture.pointers.has(event.pointerId)) {
      return;
    }
    const isTap =
      allowTap &&
      kind === 'camera' &&
      gesture.pointers.size === 1 &&
      !gesture.moved &&
      Date.now() - gesture.startedAt < 600;
    const tapX = event.clientX;
    const tapY = event.clientY;
    gesture.pointers.delete(event.pointerId);
    if (typeof gesture.element.releasePointerCapture === 'function') {
      try {
        gesture.element.releasePointerCapture(event.pointerId);
      } catch {
        // Pointer capture is a progressive enhancement.
      }
    }

    if (gesture.pointers.size === 0) {
      this.setGestureTarget(kind, null);
      if (isTap) {
        this.focusCameraAt(tapX, tapY);
      }
      return;
    }

    const remaining = [...gesture.pointers.values()][0];
    const state = this.zoomState(kind);
    gesture.startX = remaining?.x ?? event.clientX;
    gesture.startY = remaining?.y ?? event.clientY;
    gesture.startPanX = state.panX;
    gesture.startPanY = state.panY;
    gesture.startZoom = state.zoom;
    gesture.moved = true;
    gesture.startedAt = Date.now();
  }

  private clearTimer(timer: ReturnType<typeof setTimeout> | null): void {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeVin(value: string | null | undefined): string {
  return (value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function currentDate(): string {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function perimeterLabel(perimeter: InspectionPerimeter): string {
  return PERIMETERS.find((item) => item.id === perimeter)?.label ?? perimeter;
}

async function createNativeQrDetector(): Promise<NativeQrDetector | null> {
  const Detector = (globalThis as { BarcodeDetector?: NativeQrDetectorCtor }).BarcodeDetector;
  if (!Detector) {
    return null;
  }
  try {
    if (Detector.getSupportedFormats) {
      const formats = await Detector.getSupportedFormats();
      if (!formats.includes('qr_code')) {
        return null;
      }
    }
    return new Detector({ formats: ['qr_code'] });
  } catch {
    return null;
  }
}
