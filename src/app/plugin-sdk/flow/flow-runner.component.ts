import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  effect,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { CapsuleComponent } from '../components/capsule/capsule.component';
import { ImageComponent } from '../components/image/image.component';
import { InputFieldComponent } from '../components/input-field/input-field.component';
import { LoadingComponent } from '../components/loading/loading.component';
import { MediaCarouselComponent } from '../components/media-carousel/media-carousel.component';
import { NavButtonComponent } from '../components/nav-button/nav-button.component';
import { PillComponent } from '../components/pill/pill.component';
import { SelectFieldComponent } from '../components/select-field/select-field.component';
import type { InputFieldType } from '../components/form/form.models';
import type {
  FlowContext,
  FlowDefinition,
  FlowFieldDef,
  FlowPhotoStep,
  FlowPhotoTarget,
  FlowReviewStep,
  FlowResumeState,
  FlowScanStep,
  FlowStep,
  FlowSuccessAction,
  FlowSummary,
  FlowValues,
} from './flow.models';

interface ShotState {
  status: 'queued' | 'uploading' | 'ready' | 'error';
  previewUrl: string;
  imageId?: string;
  error?: string;
  progress?: number;
  ownedPreview?: boolean;
}

interface TargetShot {
  key: string;
  index: number;
  shot: ShotState;
}

interface PhotoThumb {
  key: string;
  target: FlowPhotoTarget;
  targetIndex: number;
  shotIndex: number;
  shot: ShotState | null;
}

interface ReviewTile {
  key: string;
  targetId: string;
  targetIndex: number;
  shotIndex: number;
  label: string;
  shot: ShotState | null;
}

interface FieldRow {
  def: FlowFieldDef;
  control: FormControl<string>;
}

interface PhotoPreviewState {
  stepId: string;
  stepIndex: number;
  targetId: string;
  label: string;
  targetIndex: number;
  shotIndex: number;
  position: string;
  previewUrl: string;
  file?: File;
  imageId?: string;
  owned: boolean;
  returnStepIndex: number;
  returnTargetIndex: number;
}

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
 * Generic camera-first flow runner.
 *
 * Renders a declarative list of steps (scan, photo targets, review), keeps
 * camera/gesture/upload state generic, and delegates persistence and domain
 * lookups to the plugin through `FlowDefinition`.
 */
@Component({
  selector: 'app-flow-runner',
  imports: [
    CapsuleComponent,
    ImageComponent,
    InputFieldComponent,
    LoadingComponent,
    MediaCarouselComponent,
    NavButtonComponent,
    PillComponent,
    ReactiveFormsModule,
    SelectFieldComponent,
  ],
  templateUrl: './flow-runner.component.html',
  styleUrl: './flow-runner.component.css',
})
export class FlowRunnerComponent implements OnInit, OnDestroy {
  readonly flow = input.required<FlowDefinition>();

  private readonly videoRef = viewChild<ElementRef<HTMLVideoElement>>('cameraVideo');
  private readonly fileInputRef = viewChild<ElementRef<HTMLInputElement>>('cameraFileInput');

  readonly stepIndex = signal(0);
  readonly targetIndex = signal(0);
  readonly values = signal<FlowValues>({});
  readonly context = signal<FlowContext>({});
  readonly shots = signal<ReadonlyMap<string, ShotState>>(new Map());
  readonly fieldRows = signal<FieldRow[]>([]);
  readonly scanControl = new FormControl('', { nonNullable: true });
  readonly error = signal<string | null>(null);
  readonly cameraError = signal<string | null>(null);
  readonly cameraReady = signal(false);
  readonly focusPoint = signal<{ x: number; y: number; key: number } | null>(null);
  readonly cameraZoom = signal(1);
  readonly cameraPanX = signal(0);
  readonly cameraPanY = signal(0);
  readonly cameraTransform = computed(() => {
    const zoom = this.cameraZoom();
    const x = this.cameraPanX();
    const y = this.cameraPanY();
    return zoom === 1 && x === 0 && y === 0 ? null : `translate(${x}px, ${y}px) scale(${zoom})`;
  });
  readonly previewZoom = signal(1);
  readonly previewPanX = signal(0);
  readonly previewPanY = signal(0);
  readonly resolving = signal(false);
  readonly finishing = signal(false);
  readonly cancelling = signal(false);
  readonly capturing = signal(false);
  readonly completed = signal(false);
  readonly restoring = signal(false);
  readonly restoreError = signal<string | null>(null);
  readonly scanStatus = signal('Point the camera at the QR');
  readonly scanSuccess = signal<string | null>(null);
  readonly photoPreview = signal<PhotoPreviewState | null>(null);
  readonly cameraFallbackMessage = signal(
    'Camera unavailable. Enter the code manually and choose photos from the device.',
  );

  readonly currentStep = computed<FlowStep | null>(() => {
    const definition = this.flow();
    return definition.steps[this.stepIndex()] ?? null;
  });
  readonly totalSteps = computed(() => this.flow().steps.length);
  readonly currentPhotoStep = computed<FlowPhotoStep | null>(() => {
    const step = this.currentStep();
    return step?.kind === 'photo' ? step : null;
  });
  readonly currentReviewStep = computed<FlowReviewStep | null>(() => {
    const step = this.currentStep();
    return step?.kind === 'review' ? step : null;
  });
  readonly currentTarget = computed<FlowPhotoTarget | null>(() => {
    const step = this.currentPhotoStep();
    return step ? (step.targets[this.targetIndex()] ?? null) : null;
  });
  readonly currentShot = computed<ShotState | null>(() => {
    const step = this.currentPhotoStep();
    const target = this.currentTarget();
    return step && target ? (this.shotFor(step.id, target.id, 0) ?? null) : null;
  });
  readonly uploadsPending = computed(() =>
    [...this.shots().values()].some(
      (shot) => shot.status === 'queued' || shot.status === 'uploading',
    ),
  );
  readonly allReady = computed(() => {
    for (const step of this.flow().steps) {
      if (step.kind !== 'photo') {
        continue;
      }
      for (const target of step.targets) {
        if (target.multiple) {
          const entries = this.targetShots(step.id, target.id);
          if (entries.some((entry) => entry.shot.status === 'error')) {
            return false;
          }
          const ready = entries.filter((entry) => entry.shot.status === 'ready').length;
          if (ready < (target.minPhotos ?? 1)) {
            return false;
          }
        } else if (this.shots().get(this.shotKey(step.id, target.id))?.status !== 'ready') {
          return false;
        }
      }
    }
    return true;
  });
  readonly canFinish = computed(
    () => this.allReady() && !this.uploadsPending() && !this.finishing() && !this.cancelling(),
  );
  readonly reviewSummary = computed<FlowSummary>(() => {
    const step = this.currentReviewStep();
    if (!step?.summary) {
      return {};
    }
    return step.summary(this.values(), this.context());
  });
  readonly reviewPhotoStep = computed<FlowPhotoStep | null>(() => {
    const step = this.currentReviewStep();
    return step?.photosFrom ? this.photoStepById(step.photosFrom) : null;
  });
  readonly reviewTiles = computed<readonly ReviewTile[]>(() => {
    const step = this.currentReviewStep();
    if (!step?.photosFrom) {
      return [];
    }
    const photoStep = this.photoStepById(step.photosFrom);
    if (!photoStep) {
      return [];
    }
    const shots = this.shots();
    const tiles: ReviewTile[] = [];
    photoStep.targets.forEach((target, targetIndex) => {
      if (target.multiple) {
        const entries = this.targetShots(photoStep.id, target.id);
        for (const entry of entries) {
          tiles.push({
            key: entry.key,
            targetId: target.id,
            targetIndex,
            shotIndex: entry.index,
            label: entries.length > 1 ? `${target.label} ${entry.index + 1}` : target.label,
            shot: entry.shot,
          });
        }
        return;
      }
      const key = this.shotKey(photoStep.id, target.id, 0);
      tiles.push({
        key,
        targetId: target.id,
        targetIndex,
        shotIndex: 0,
        label: target.label,
        shot: shots.get(key) ?? null,
      });
    });
    return tiles;
  });

  readonly reviewCarouselTiles = computed<
    readonly (ReviewTile & { shot: ShotState })[]
  >(() => this.reviewTiles().filter((tile): tile is ReviewTile & { shot: ShotState } => tile.shot !== null));
  readonly reviewCarouselItems = computed(() =>
    this.reviewCarouselTiles().map((tile) => tile.shot.previewUrl),
  );
  readonly reviewCarouselLabels = computed(() =>
    this.reviewCarouselTiles().map((tile) => tile.label),
  );

  private mediaStream: MediaStream | null = null;
  private cameraRequest: Promise<void> | null = null;
  private qrTimer: ReturnType<typeof setInterval> | null = null;
  private nextStepTimer: ReturnType<typeof setTimeout> | null = null;
  private scanConfirmTimer: ReturnType<typeof setTimeout> | null = null;
  private redirectTimer: ReturnType<typeof setTimeout> | null = null;
  private focusTimer: ReturnType<typeof setTimeout> | null = null;
  private focusPointTimer: ReturnType<typeof setTimeout> | null = null;
  private focusKey = 0;
  private focusRestarting = false;
  private cameraGesture: GestureSession | null = null;
  private previewGesture: GestureSession | null = null;
  private lastCameraKind: FlowStep['kind'] | null = null;
  private uploadChain: Promise<void> = Promise.resolve();
  private resumeAfterRetake: { stepIndex: number; targetIndex: number } | null = null;
  private retakeShotIndex: number | null = null;
  private previousBodyOverflow = '';

  constructor() {
    effect(() => {
      const video = this.videoRef()?.nativeElement;
      const step = this.currentStep();
      const preview = this.photoPreview();
      const completed = this.completed();
      const kind = completed || preview ? null : (step?.kind ?? null);
      const cameraKind = kind === 'scan' || kind === 'photo' ? kind : null;

      if (cameraKind !== this.lastCameraKind) {
        this.lastCameraKind = cameraKind;
        this.resetCameraZoom();
      }

      if (!video || !cameraKind) {
        this.stopCamera();
        return;
      }

      if (cameraKind === 'scan') {
        void this.attachCamera(video).then(() => {
          if (this.isActiveScan()) {
            void this.startQrScan(video);
          }
        });
      } else {
        void this.attachCamera(video);
        this.stopQrScan();
      }
    });
  }

  ngOnInit(): void {
    this.previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    this.requestFullscreen();
    const resume = this.flow().persistence.resume;
    if (resume) {
      this.restoring.set(true);
      void this.restoreAndEnter(resume);
      return;
    }
    this.enterStep(0);
  }

  ngOnDestroy(): void {
    document.body.style.overflow = this.previousBodyOverflow;
    this.exitFullscreen();
    this.stopCamera();
    this.clearTimer(this.nextStepTimer);
    this.clearTimer(this.scanConfirmTimer);
    this.clearTimer(this.redirectTimer);
    for (const shot of this.shots().values()) {
      if (shot.ownedPreview !== false) {
        URL.revokeObjectURL(shot.previewUrl);
      }
    }
    const preview = this.photoPreview();
    if (preview?.owned) {
      URL.revokeObjectURL(preview.previewUrl);
    }
  }

  protected shotFor(stepId: string, targetId: string, shotIndex = 0): ShotState | null {
    return this.shots().get(this.shotKey(stepId, targetId, shotIndex)) ?? null;
  }

  protected canCapture(): boolean {
    const step = this.currentPhotoStep();
    const target = this.currentTarget();
    if (!step || !target) {
      return false;
    }
    if (!target.multiple) {
      const shot = this.shotFor(step.id, target.id, 0);
      return shot?.status !== 'queued' && shot?.status !== 'uploading';
    }
    const shots = this.targetShots(step.id, target.id);
    if (
      shots.some(
        (entry) => entry.shot.status === 'queued' || entry.shot.status === 'uploading',
      )
    ) {
      return false;
    }
    if (
      target.maxPhotos != null &&
      shots.length >= target.maxPhotos &&
      !shots.some((entry) => entry.shot.status === 'error')
    ) {
      return false;
    }
    return true;
  }

  protected photoThumbs(step: FlowPhotoStep): readonly PhotoThumb[] {
    const shots = this.shots();
    const thumbs: PhotoThumb[] = [];
    step.targets.forEach((target, targetIndex) => {
      if (target.multiple) {
        const entries = this.targetShots(step.id, target.id);
        if (entries.length === 0) {
          thumbs.push({
            key: `${step.id}:${target.id}:empty`,
            target,
            targetIndex,
            shotIndex: 0,
            shot: null,
          });
          return;
        }
        for (const entry of entries) {
          thumbs.push({
            key: entry.key,
            target,
            targetIndex,
            shotIndex: entry.index,
            shot: entry.shot,
          });
        }
        return;
      }
      const key = this.shotKey(step.id, target.id, 0);
      thumbs.push({
        key,
        target,
        targetIndex,
        shotIndex: 0,
        shot: shots.get(key) ?? null,
      });
    });
    return thumbs;
  }

  protected currentCanContinue(): boolean {
    const step = this.currentPhotoStep();
    const target = this.currentTarget();
    if (!step || !target?.multiple) {
      return false;
    }
    const shots = this.targetShots(step.id, target.id);
    if (
      shots.some(
        (entry) =>
          entry.shot.status === 'queued' ||
          entry.shot.status === 'uploading' ||
          entry.shot.status === 'error',
      )
    ) {
      return false;
    }
    return (
      shots.filter((entry) => entry.shot.status === 'ready').length >=
      (target.minPhotos ?? 1)
    );
  }

  protected continueTarget(): void {
    const step = this.currentPhotoStep();
    const target = this.currentTarget();
    if (!step || !target?.multiple || !this.currentCanContinue()) {
      return;
    }
    this.retakeShotIndex = null;
    this.error.set(null);
    const nextTarget = this.nextIncompleteTargetIndex(step);
    if (nextTarget != null) {
      this.targetIndex.set(nextTarget);
      return;
    }
    this.enterStep(this.stepIndex() + 1);
  }

  protected chooseFile(): void {
    this.requestFullscreen();
    this.fileInputRef()?.nativeElement.click();
  }

  protected submitManual(event: Event): void {
    event.preventDefault();
    this.requestFullscreen();
    void this.useCode(this.scanControl.value);
  }

  protected submitCode(): void {
    this.requestFullscreen();
    void this.useCode(this.scanControl.value);
  }

  protected async capture(): Promise<void> {
    this.requestFullscreen();
    const step = this.currentPhotoStep();
    const target = this.currentTarget();
    const video = this.videoRef()?.nativeElement;
    if (
      !step ||
      !target ||
      !video ||
      this.finishing() ||
      this.cancelling() ||
      !this.canCapture() ||
      this.capturing()
    ) {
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
      if (this.currentPhotoStep()?.id !== step.id || this.currentTarget()?.id !== target.id) {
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
      const base = step.fileBaseName?.(target.id) ?? target.id.toLowerCase();
      const shotIndex =
        this.retakeShotIndex ?? this.nextShotIndex(step.id, target.id, target);
      this.showPreview(
        step.id,
        target.id,
        new File([blob], `${base}.jpg`, { type: 'image/jpeg' }),
        shotIndex,
      );
    } finally {
      this.capturing.set(false);
    }
  }

  protected captureFromFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const step = this.currentPhotoStep();
    const target = this.currentTarget();
    if (file && step && target && this.canCapture()) {
      const shotIndex =
        this.retakeShotIndex ?? this.nextShotIndex(step.id, target.id, target);
      this.showPreview(step.id, target.id, file, shotIndex);
    }
  }

  protected requestReviewRetake(index: number): void {
    const step = this.currentReviewStep();
    const tile = this.reviewCarouselTiles()[index];
    if (step?.photosFrom && tile) {
      this.requestRetake(step.photosFrom, tile.targetIndex, tile.shotIndex);
    }
  }

  protected requestRetake(stepId: string, targetIndex: number, shotIndex = 0): void {
    const step = this.photoStepById(stepId);
    const target = step?.targets[targetIndex];
    if (!step || !target) {
      return;
    }
    const shot = this.shotFor(step.id, target.id, shotIndex);
    if (shot?.status === 'queued' || shot?.status === 'uploading') {
      return;
    }
    if (shot?.status === 'ready') {
      this.resetPreviewZoom();
      this.photoPreview.set({
        stepId: step.id,
        stepIndex: this.flow().steps.indexOf(step),
        targetId: target.id,
        label: target.label,
        targetIndex,
        shotIndex,
        position: this.previewPosition(step, target, targetIndex, shotIndex),
        previewUrl: shot.previewUrl,
        imageId: shot.imageId,
        owned: false,
        returnStepIndex: this.stepIndex(),
        returnTargetIndex: this.targetIndex(),
      });
      return;
    }
    this.startRetake(step.id, targetIndex, shotIndex);
  }

  protected retakePreview(): void {
    const preview = this.photoPreview();
    if (!preview) {
      return;
    }
    const step = this.photoStepById(preview.stepId);
    const target = step?.targets.find((item) => item.id === preview.targetId);
    this.retakeShotIndex = target?.multiple ? preview.shotIndex : null;
    this.resetPreviewZoom();
    this.photoPreview.set(null);
    if (preview.owned) {
      URL.revokeObjectURL(preview.previewUrl);
    } else {
      this.resumeAfterRetake = {
        stepIndex: preview.returnStepIndex,
        targetIndex: preview.returnTargetIndex,
      };
    }
    this.error.set(null);
    this.resetCameraZoom();
    this.stepIndex.set(preview.stepIndex);
    this.targetIndex.set(preview.targetIndex);
  }

  protected confirmPreview(): void {
    const preview = this.photoPreview();
    if (!preview) {
      return;
    }
    this.resetPreviewZoom();
    this.photoPreview.set(null);

    if (!preview.file) {
      this.retakeShotIndex = null;
      this.stepIndex.set(preview.returnStepIndex);
      this.targetIndex.set(preview.returnTargetIndex);
      return;
    }

    if (preview.owned) {
      URL.revokeObjectURL(preview.previewUrl);
    }
    this.stepIndex.set(preview.stepIndex);
    this.targetIndex.set(preview.targetIndex);
    this.acceptPhoto(preview.stepId, preview.targetId, preview.shotIndex, preview.file);
  }

  protected async finish(): Promise<void> {
    const step = this.currentReviewStep();
    if (!step || this.finishing() || this.cancelling()) {
      return;
    }

    this.finishing.set(true);
    this.error.set(null);

    try {
      await this.uploadChain;

      const missing = this.findMissingPhoto();
      if (missing) {
        this.error.set('Wait for all photos to finish uploading.');
        this.stepIndex.set(missing.stepIndex);
        this.targetIndex.set(missing.targetIndex);
        return;
      }

      if (this.fieldRows().some((row) => row.control.invalid)) {
        for (const row of this.fieldRows()) {
          row.control.markAsTouched();
        }
        this.error.set('Fill in the required fields.');
        return;
      }

      this.captureReviewFields(step);
      await this.flow().persistence.complete(this.values(), this.context());
      this.completed.set(true);
      this.exitFullscreen();
      this.scheduleSuccessAction();
    } catch (error) {
      this.error.set(this.errorText(error));
    } finally {
      this.finishing.set(false);
    }
  }

  protected async cancel(): Promise<void> {
    if (this.cancelling() || this.finishing()) {
      return;
    }
    this.cancelling.set(true);
    this.error.set(null);
    const step = this.currentReviewStep();
    try {
      await this.uploadChain;
      if (step) {
        this.captureReviewFields(step);
      }
      await this.flow().persistence.cancel?.(this.values(), this.context());
      this.exit();
    } catch (error) {
      this.error.set(this.errorText(error));
    } finally {
      this.cancelling.set(false);
    }
  }

  protected exit(): void {
    this.clearTimer(this.redirectTimer);
    this.exitFullscreen();
    const onExit = this.flow().onExit;
    if (onExit) {
      onExit();
    }
  }

  private requestFullscreen(): void {
    if (typeof document === 'undefined' || document.fullscreenElement) {
      return;
    }
    const root = document.documentElement;
    if (typeof root.requestFullscreen !== 'function') {
      return;
    }
    try {
      const result = root.requestFullscreen({ navigationUI: 'hide' });
      if (result && typeof result.catch === 'function') {
        void result.catch(() => this.requestPlainFullscreen(root));
      }
    } catch {
      this.requestPlainFullscreen(root);
    }
  }

  private requestPlainFullscreen(root: HTMLElement): void {
    if (document.fullscreenElement || typeof root.requestFullscreen !== 'function') {
      return;
    }
    try {
      const result = root.requestFullscreen();
      if (result && typeof result.catch === 'function') {
        void result.catch(() => undefined);
      }
    } catch {
      // Fullscreen is best-effort; the flow still works without it.
    }
  }

  private exitFullscreen(): void {
    if (
      typeof document === 'undefined' ||
      !document.fullscreenElement ||
      typeof document.exitFullscreen !== 'function'
    ) {
      return;
    }
    void document.exitFullscreen().catch(() => undefined);
  }

  protected successMessage(): string {
    const success = this.flow().success;
    return success?.message?.(this.values(), this.context()) ?? '';
  }

  protected successCard(): FlowSummary {
    const success = this.flow().success;
    return success?.card?.(this.values(), this.context()) ?? {};
  }

  protected runSuccessAction(action: FlowSuccessAction | undefined): void {
    if (!action) {
      return;
    }
    this.clearTimer(this.redirectTimer);
    action.run(this.values(), this.context());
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
    return this.flow().errorFallback ?? 'The flow could not be saved. Try again.';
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

  private enterStep(index: number): void {
    const definition = this.flow();
    const bounded = clampIndex(index, 0, Math.max(0, definition.steps.length - 1));
    this.stepIndex.set(bounded);
    const step = definition.steps[bounded];
    this.error.set(null);
    this.photoPreview.set(null);
    this.retakeShotIndex = null;
    this.resetCameraSize();
    if (!step) {
      return;
    }
    if (step.kind === 'scan') {
      this.enterScan(step);
    } else if (step.kind === 'photo') {
      this.targetIndex.set(0);
      this.scanSuccess.set(null);
      this.cameraFallbackMessage.set(
        step.cameraUnavailableMessage ??
          'Camera unavailable. Choose photos from the device instead.',
      );
      this.stopQrScan();
    } else {
      this.enterReview(step);
      this.stopQrScan();
    }
  }

  private async restoreAndEnter(
    resume: () => Promise<FlowResumeState | null>,
  ): Promise<void> {
    try {
      const state = await resume();
      if (!state) {
        this.enterStep(0);
        return;
      }
      this.applyResumeState(state);
      const startIndex = state.stepId
        ? this.flow().steps.findIndex((step) => step.id === state.stepId)
        : 0;
      this.enterStep(startIndex >= 0 ? startIndex : 0);
      if (state.targetIndex != null && this.currentStep()?.kind === 'photo') {
        this.targetIndex.set(state.targetIndex);
      }
    } catch (error) {
      this.restoreError.set(this.errorText(error));
    } finally {
      this.restoring.set(false);
    }
  }

  private applyResumeState(state: FlowResumeState): void {
    if (state.context) {
      this.context.update((current) => ({ ...current, ...state.context }));
    }
    if (state.values) {
      this.values.update((current) => ({ ...current, ...state.values }));
    }
    const photos = state.photos ?? [];
    if (photos.length === 0) {
      return;
    }
    this.shots.update((current) => {
      const next = new Map(current);
      for (const photo of photos) {
        const key = this.shotKey(photo.stepId, photo.targetId, photo.shotIndex ?? 0);
        next.set(key, {
          status: 'ready',
          previewUrl: photo.previewUrl,
          imageId: photo.imageId,
          progress: 100,
          ownedPreview: false,
        });
      }
      return next;
    });
  }

  private enterScan(step: FlowScanStep): void {
    this.scanSuccess.set(null);
    this.scanControl.setValue('');
    this.scanStatus.set(step.instruction ?? 'Point the camera at the QR');
    this.cameraFallbackMessage.set(
      step.cameraUnavailableMessage ??
        'Camera unavailable. Enter the code manually and choose photos from the device.',
    );
  }

  private enterReview(step: FlowReviewStep): void {
    const previous = (this.values()[step.id] as Record<string, string> | undefined) ?? {};
    this.fieldRows.set(
      (step.fields ?? []).map((def) => ({
        def,
        control: new FormControl(previous[def.id] ?? def.defaultValue ?? '', {
          nonNullable: true,
          validators: def.required ? [Validators.required] : [],
        }),
      })),
    );
    if (!step.summary) {
      return;
    }
    this.cameraFallbackMessage.set(
      'Camera unavailable. Choose photos from the device instead.',
    );
  }

  private captureReviewFields(step: FlowReviewStep): void {
    const entries: Record<string, string> = {};
    for (const row of this.fieldRows()) {
      entries[row.def.id] = row.control.value;
    }
    this.values.update((current) => ({ ...current, [step.id]: entries }));
  }

  private resetCameraSize(): void {
    this.resetCameraZoom();
    this.resetPreviewZoom();
  }

  private async useCode(rawValue: string): Promise<void> {
    const step = this.currentStep();
    if (!step || step.kind !== 'scan' || this.resolving()) {
      return;
    }
    this.clearTimer(this.scanConfirmTimer);
    this.scanConfirmTimer = null;

    const normalize = step.normalize ?? ((value: string) => value.trim());
    const value = normalize(rawValue);
    if (!value) {
      this.error.set(step.invalidMessage ?? 'Enter a valid code.');
      return;
    }

    this.resolving.set(true);
    this.error.set(null);
    this.scanStatus.set('Looking up…');
    this.stopQrScan();

    try {
      const outcome = await step.resolve(value, this.context());
      this.values.update((current) => ({ ...current, [step.id]: value }));
      if (outcome?.context) {
        this.context.update((current) => ({ ...current, ...outcome.context }));
      }
      this.scanSuccess.set(null);
      this.resolving.set(false);
      this.enterStep(this.stepIndex() + 1);
    } catch (error) {
      this.error.set(this.errorText(error));
      this.scanSuccess.set(null);
      this.scanStatus.set(step.instruction ?? 'Point the camera at the QR');
      this.resumeQrScan();
    } finally {
      this.resolving.set(false);
    }
  }

  private showPreview(
    stepId: string,
    targetId: string,
    file: File,
    shotIndex: number,
  ): void {
    const step = this.photoStepById(stepId);
    const target = step?.targets.find((item) => item.id === targetId);
    if (!step || !target) {
      return;
    }
    const stepPos = this.flow().steps.indexOf(step);
    const targetPos = this.targetIndex();
    this.resetCameraZoom();
    this.resetPreviewZoom();
    const previous = this.photoPreview();
    if (previous?.owned) {
      URL.revokeObjectURL(previous.previewUrl);
    }
    this.photoPreview.set({
      stepId,
      stepIndex: stepPos,
      targetId,
      label: target.label,
      targetIndex: targetPos,
      shotIndex,
      position: this.previewPosition(step, target, targetPos, shotIndex),
      file,
      previewUrl: URL.createObjectURL(file),
      owned: true,
      returnStepIndex: this.stepIndex(),
      returnTargetIndex: targetPos,
    });
    this.error.set(null);
    this.stopQrScan();
  }

  private acceptPhoto(stepId: string, targetId: string, shotIndex: number, file: File): void {
    const previous = this.shotFor(stepId, targetId, shotIndex);
    if (previous?.previewUrl && previous.ownedPreview !== false) {
      URL.revokeObjectURL(previous.previewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    this.shots.update((current) =>
      new Map(current).set(this.shotKey(stepId, targetId, shotIndex), {
        status: 'queued',
        previewUrl,
        imageId: previous?.imageId,
        progress: 0,
        ownedPreview: true,
      }),
    );
    this.error.set(null);
    this.retakeShotIndex = null;
    this.enqueueUpload(stepId, targetId, shotIndex, file, previewUrl, previous?.imageId);
  }

  private enqueueUpload(
    stepId: string,
    targetId: string,
    shotIndex: number,
    file: File,
    previewUrl: string,
    previousImageId?: string,
  ): void {
    this.uploadChain = this.uploadChain.then(async () => {
      const key = this.shotKey(stepId, targetId, shotIndex);
      try {
        const live = this.shots().get(key);
        if (live?.previewUrl === previewUrl) {
          this.updateShot(key, { ...live, status: 'uploading', progress: 0 });
        }
        const image = await this.flow().persistence.uploadPhoto(
          stepId,
          targetId,
          file,
          previousImageId,
          (percent) => {
            const uploading = this.shots().get(key);
            if (uploading?.previewUrl === previewUrl) {
              this.updateShot(key, { ...uploading, status: 'uploading', progress: percent });
            }
          },
        );
        const current = this.shots().get(key);
        if (current?.previewUrl !== previewUrl) {
          await this.flow().persistence.deletePhoto?.(stepId, targetId, image.id).catch(() => {});
          return;
        }
        this.updateShot(key, {
          status: 'ready',
          previewUrl,
          imageId: image.id,
          progress: 100,
          ownedPreview: true,
        });
        this.afterUploadReady(stepId, targetId);
      } catch (error) {
        const current = this.shots().get(key);
        if (current?.previewUrl === previewUrl) {
          this.updateShot(key, {
            ...current,
            status: 'error',
            imageId: undefined,
            error: this.errorText(error),
          });
        }
        const label =
          this.photoStepById(stepId)?.targets.find((target) => target.id === targetId)?.label ??
          targetId;
        this.error.set(`Photo upload failed for ${label}.`);
      }
    });
  }

  private afterUploadReady(stepId: string, targetId: string): void {
    if (this.resumeAfterRetake) {
      const resume = this.resumeAfterRetake;
      this.resumeAfterRetake = null;
      this.stepIndex.set(resume.stepIndex);
      this.targetIndex.set(resume.targetIndex);
      return;
    }
    const step = this.photoStepById(stepId);
    const active = this.currentPhotoStep();
    if (!step || !active || active.id !== step.id || this.finishing() || this.cancelling()) {
      return;
    }
    const position = step.targets.findIndex((target) => target.id === targetId);
    if (position < 0 || position !== this.targetIndex()) {
      return;
    }
    if (step.targets[position]?.multiple) {
      return;
    }
    const nextTarget = this.nextIncompleteTargetIndex(step);
    if (nextTarget != null) {
      this.targetIndex.set(nextTarget);
      return;
    }
    const stepIndex = this.stepIndex();
    this.clearTimer(this.nextStepTimer);
    this.nextStepTimer = setTimeout(() => {
      this.nextStepTimer = null;
      if (
        this.stepIndex() === stepIndex &&
        !this.photoPreview() &&
        !this.completed() &&
        this.nextIncompleteTargetIndex(step) == null
      ) {
        this.enterStep(stepIndex + 1);
      }
    }, 450);
  }

  private findMissingPhoto(): { stepIndex: number; targetIndex: number } | null {
    const steps = this.flow().steps;
    for (let stepIndex = 0; stepIndex < steps.length; stepIndex++) {
      const step = steps[stepIndex];
      if (step?.kind !== 'photo') {
        continue;
      }
      for (let targetIndex = 0; targetIndex < step.targets.length; targetIndex++) {
        const target = step.targets[targetIndex];
        if (!target) {
          return { stepIndex, targetIndex };
        }
        if (target.multiple) {
          const ready = this.targetShots(step.id, target.id).filter(
            (entry) => entry.shot.status === 'ready',
          ).length;
          if (ready < (target.minPhotos ?? 1)) {
            return { stepIndex, targetIndex };
          }
          continue;
        }
        if (this.shots().get(this.shotKey(step.id, target.id, 0))?.status !== 'ready') {
          return { stepIndex, targetIndex };
        }
      }
    }
    return null;
  }

  private scheduleSuccessAction(): void {
    const success = this.flow().success;
    if (!success?.autoAction || !success.autoActionMs) {
      return;
    }
    this.clearTimer(this.redirectTimer);
    this.redirectTimer = setTimeout(() => {
      this.redirectTimer = null;
      success.autoAction?.(this.values(), this.context());
    }, success.autoActionMs);
  }

  private updateShot(key: string, shot: ShotState): void {
    this.shots.update((current) => new Map(current).set(key, shot));
  }

  private shotKey(stepId: string, targetId: string, shotIndex = 0): string {
    return `${stepId}:${targetId}:${shotIndex}`;
  }

  private targetShots(stepId: string, targetId: string): readonly TargetShot[] {
    const prefix = `${stepId}:${targetId}:`;
    const entries: TargetShot[] = [];
    for (const [key, shot] of this.shots()) {
      if (!key.startsWith(prefix)) {
        continue;
      }
      const index = Number(key.slice(prefix.length));
      if (Number.isInteger(index) && index >= 0) {
        entries.push({ key, index, shot });
      }
    }
    return entries.sort((first, second) => first.index - second.index);
  }

  private nextIncompleteTargetIndex(step: FlowPhotoStep): number | null {
    for (let index = 0; index < step.targets.length; index++) {
      const target = step.targets[index];
      if (!target) {
        continue;
      }
      if (target.multiple) {
        const ready = this.targetShots(step.id, target.id).filter(
          (entry) => entry.shot.status === 'ready',
        ).length;
        if (ready < (target.minPhotos ?? 1)) {
          return index;
        }
        continue;
      }
      if (this.shots().get(this.shotKey(step.id, target.id, 0))?.status !== 'ready') {
        return index;
      }
    }
    return null;
  }

  private nextShotIndex(
    stepId: string,
    targetId: string,
    target: FlowPhotoTarget,
  ): number {
    if (!target.multiple) {
      return 0;
    }
    const shots = this.targetShots(stepId, targetId);
    const errored = shots.find((entry) => entry.shot.status === 'error');
    if (errored) {
      return errored.index;
    }
    const maxIndex = shots.reduce((max, entry) => Math.max(max, entry.index), -1);
    return maxIndex + 1;
  }

  private previewPosition(
    step: FlowPhotoStep,
    target: FlowPhotoTarget,
    targetIndex: number,
    shotIndex: number,
  ): string {
    if (target.multiple) {
      return target.maxPhotos
        ? `Photo ${shotIndex + 1} of ${target.maxPhotos}`
        : `Photo ${shotIndex + 1}`;
    }
    return `Photo ${targetIndex + 1} of ${step.targets.length}`;
  }

  private photoStepById(id: string): FlowPhotoStep | null {
    return this.flow().steps.find((step): step is FlowPhotoStep => step.id === id && step.kind === 'photo') ?? null;
  }

  private isActiveScan(): boolean {
    const step = this.currentStep();
    return step?.kind === 'scan' && !this.photoPreview() && !this.completed();
  }

  private startRetake(stepId: string, targetIndex: number, shotIndex = 0): void {
    const step = this.photoStepById(stepId);
    const target = step?.targets[targetIndex];
    if (!step || !target) {
      return;
    }
    this.resumeAfterRetake = null;
    this.retakeShotIndex = target.multiple ? shotIndex : null;
    this.error.set(null);
    this.resetCameraZoom();
    this.stepIndex.set(this.flow().steps.indexOf(step));
    this.targetIndex.set(targetIndex);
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
        this.cameraError.set(this.cameraFallbackMessage());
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
    if (!this.isActiveScan()) {
      return;
    }

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      return;
    }

    let busy = false;
    this.scanSuccess.set(null);
    this.scanStatus.set('Scanning…');
    this.qrTimer = setInterval(() => {
      if (busy) {
        return;
      }
      if (!this.isActiveScan()) {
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
          if (data && this.isActiveScan()) {
            this.stopQrScan();
            this.confirmQrScan(data);
          }
        } finally {
          busy = false;
        }
      })();
    }, 250);
  }

  private confirmQrScan(rawValue: string): void {
    const step = this.currentStep();
    if (!step || step.kind !== 'scan') {
      return;
    }
    const normalize = step.normalize ?? ((value: string) => value.trim());
    const value = normalize(rawValue);
    if (!value) {
      this.resumeQrScan();
      return;
    }
    this.scanSuccess.set(value);
    this.scanStatus.set('Scanned');
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(80);
    }
    this.clearTimer(this.scanConfirmTimer);
    this.scanConfirmTimer = setTimeout(() => {
      this.scanConfirmTimer = null;
      void this.useCode(value);
    }, 700);
  }

  private resumeQrScan(): void {
    if (!this.isActiveScan()) {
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
        if (track.readyState === 'live' && (modes.length === 0 || modes.includes('continuous'))) {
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
    const step = this.currentStep();
    if (!step || (step.kind !== 'scan' && step.kind !== 'photo')) {
      return;
    }
    const stepIndex = this.stepIndex();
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
      const active = this.currentStep();
      if (
        this.stepIndex() !== stepIndex ||
        !active ||
        (active.kind !== 'scan' && active.kind !== 'photo') ||
        this.photoPreview() ||
        this.completed()
      ) {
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

  protected fieldType(def: FlowFieldDef): InputFieldType {
    return def.type ?? 'text';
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
}

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampIndex(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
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
