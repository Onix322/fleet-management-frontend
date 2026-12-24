import type { InputFieldType, SelectOption } from '../components/form/form.models';

/** Arbitrary data collected by a flow besides the step values. */
export type FlowContext = Record<string, unknown>;

/** Values collected per step id. */
export type FlowValues = Record<string, unknown>;

export interface FlowScanOutcome {
  context?: FlowContext;
}

/**
 * One code/QR scanning screen with a manual fallback input.
 *
 * The plugin supplies `resolve`, which can look data up and reject with a
 * user-facing `Error`. The SDK never knows what the code represents.
 */
export interface FlowScanStep {
  kind: 'scan';
  id: string;
  title: string;
  instruction?: string;
  inputLabel?: string;
  inputPlaceholder?: string;
  maxLength?: number;
  normalize?: (value: string) => string;
  resolve: (value: string, context: FlowContext) => Promise<FlowScanOutcome | void>;
  invalidMessage?: string;
  cameraUnavailableMessage?: string;
}

export interface FlowPhotoTarget {
  id: string;
  label: string;
  /** When true, the same target can collect several photos. */
  multiple?: boolean;
  /** Minimum required photos for a `multiple` target (default 1). */
  minPhotos?: number;
  /** Maximum photos allowed for a `multiple` target. */
  maxPhotos?: number;
}

/** One camera screen that captures every target in order. */
export interface FlowPhotoStep {
  kind: 'photo';
  id: string;
  title: string;
  targets: readonly FlowPhotoTarget[];
  cameraUnavailableMessage?: string;
  fileBaseName?: (targetId: string) => string;
  continueLabel?: string;
}

export interface FlowFieldDef {
  id: string;
  label: string;
  placeholder?: string;
  type?: InputFieldType;
  required?: boolean;
  maxlength?: number;
  inputmode?: string;
  /** Renders a select field when provided. */
  options?: readonly SelectOption[];
  defaultValue?: string;
}

export interface FlowSummaryRow {
  label: string;
  value: string;
}

export interface FlowSummary {
  title?: string;
  subtitle?: string;
  rows?: readonly FlowSummaryRow[];
  statusLabel?: string;
}

/** Photo already stored for a flow step when resuming. */
export interface FlowInitialPhoto {
  stepId: string;
  targetId: string;
  /** Defaults to 0. */
  shotIndex?: number;
  imageId: string;
  previewUrl: string;
}

/** Saved session state returned by `FlowPersistence.resume`. */
export interface FlowResumeState {
  stepId?: string;
  targetIndex?: number;
  context?: FlowContext;
  values?: FlowValues;
  photos?: readonly FlowInitialPhoto[];
}

/** Final step: summary of earlier steps, optional fields, finish and cancel. */
export interface FlowReviewStep {
  kind: 'review';
  id: string;
  title: string;
  description?: string;
  fields?: readonly FlowFieldDef[];
  /** Step id of a photo step whose shots are shown as a grid. */
  photosFrom?: string;
  summary?: (values: FlowValues, context: FlowContext) => FlowSummary;
  finishLabel?: string;
  cancelLabel?: string;
  pendingLabel?: string;
}

export interface FlowSuccessAction {
  label: string;
  icon: string;
  run: (values: FlowValues, context: FlowContext) => void;
}

/** Screen shown after `FlowPersistence.complete` resolves. */
export interface FlowSuccessView {
  title: string;
  message?: (values: FlowValues, context: FlowContext) => string;
  card?: (values: FlowValues, context: FlowContext) => FlowSummary;
  primaryAction?: FlowSuccessAction;
  secondaryAction?: FlowSuccessAction;
  hint?: string;
  autoActionMs?: number;
  autoAction?: (values: FlowValues, context: FlowContext) => void;
}

export type FlowStep = FlowScanStep | FlowPhotoStep | FlowReviewStep;

/**
 * Adapter supplied by the plugin so the flow can persist while it runs.
 * Uploads happen per photo, immediately after the preview is confirmed.
 */
export interface FlowPersistence {
  uploadPhoto(
    stepId: string,
    targetId: string,
    file: File,
    previousImageId: string | undefined,
    onProgress: (percent: number) => void,
  ): Promise<{ id: string }>;
  deletePhoto?(stepId: string, targetId: string, imageId: string): Promise<void>;
  /** Optional saved session to restore before the first step is entered. */
  resume?(): Promise<FlowResumeState | null>;
  complete(values: FlowValues, context: FlowContext): Promise<void>;
  cancel?(values: FlowValues, context: FlowContext): Promise<void>;
}

export interface FlowDefinition {
  id: string;
  steps: readonly FlowStep[];
  persistence: FlowPersistence;
  success?: FlowSuccessView;
  /** Fallback text when an unknown error is thrown. */
  errorFallback?: string;
  /** Called when the user exits without finishing or cancelling. */
  onExit?: () => void;
}
