import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type {
  FlowDefinition,
  FlowInitialPhoto,
  FlowReviewStep,
  FlowResumeState,
  FlowValues,
} from '../../../plugin-sdk';
import type { InspectionPerimeter, VanPageDto } from '../../../models/models';
import type { FleetDataService } from '../fleet-data.service';
import type { ReportDraftsDataService } from '../report-drafts/report-drafts-data.service';

interface InspectionContext {
  vehicle?: VanPageDto;
  draftId?: string;
  title?: string;
}

const PERIMETERS: readonly { id: InspectionPerimeter; label: string }[] = [
  { id: 'LEFT', label: 'Left' },
  { id: 'FRONT_LEFT', label: 'Front left' },
  { id: 'FRONT', label: 'Front' },
  { id: 'FRONT_RIGHT', label: 'Front right' },
  { id: 'RIGHT', label: 'Right' },
  { id: 'REAR_RIGHT', label: 'Rear right' },
  { id: 'REAR', label: 'Rear' },
  { id: 'REAR_LEFT', label: 'Rear left' },
];

export interface InspectionFlowDeps {
  fleet: FleetDataService;
  drafts: ReportDraftsDataService;
  router: Router;
  location: Location;
  initialDraftId?: string;
}

/** Reusable flow definition for a camera-first vehicle inspection. */
export function createInspectionFlow({
  fleet,
  drafts,
  router,
  location,
  initialDraftId,
}: InspectionFlowDeps): FlowDefinition {
  let draftId: string | null = null;
  let title = '';
  let vehicle: VanPageDto | null = null;
  let cancelled = false;

  const openVehicle = (): void => {
    if (!vehicle) {
      void router.navigate(['/plugins', 'fleet']);
      return;
    }
    void router.navigate(['/plugins', 'fleet', 'vehicle', vehicle.id], {
      queryParams: { history: 'inspections' },
    });
  };

  const reviewStep: FlowReviewStep = {
    kind: 'review',
    id: 'details',
    title: 'Finish inspection',
    description: `All ${PERIMETERS.length} photos captured.`,
    photosFrom: 'photos',
    fields: [
      {
        id: 'notes',
        label: 'Notes (optional)',
        placeholder: 'Anything unusual?',
      },
    ],
    finishLabel: 'Finish inspection',
    cancelLabel: 'Cancel inspection',
    pendingLabel: 'Uploading photos…',
    summary: () => ({
      title: vehicle?.licensePlate,
      subtitle: vehicle?.vin,
      statusLabel: 'Completed',
    }),
  };

  const resumeDraft = async (id: string): Promise<FlowResumeState | null> => {
    const draft = await firstValueFrom(drafts.getDraft('inspection', id));
    if (!draft.vehicleId) {
      return null;
    }
    const found = await firstValueFrom(fleet.getVanPage(draft.vehicleId));
    vehicle = found;
    draftId = draft.id;
    title = draft.title?.trim() || `Inspection ${found.licensePlate} ${currentDate()}`;

    const photos: FlowInitialPhoto[] = [];
    for (const image of draft.images ?? []) {
      const previewUrl = await drafts.loadDraftImageUrl('inspection', draft.id, image.id);
      if (previewUrl) {
        photos.push({
          stepId: 'photos',
          targetId: image.inspectionPerimeter,
          imageId: image.id,
          previewUrl,
        });
      }
    }

    const captured = new Set(photos.map((photo) => photo.targetId));
    const missingIndex = PERIMETERS.findIndex((perimeter) => !captured.has(perimeter.id));
    const context = { vehicle: found, draftId: draft.id, title } satisfies InspectionContext;
    const values: FlowValues = {
      [reviewStep.id]: { notes: draft.description ?? '' },
    };
    if (missingIndex < 0) {
      return { stepId: reviewStep.id, context, values, photos };
    }
    return { stepId: 'photos', targetIndex: missingIndex, context, values, photos };
  };

  return {
    id: 'inspection',
    errorFallback: 'The inspection could not be saved. Check that the backend is running.',
    steps: [
      {
        kind: 'scan',
        id: 'vin',
        title: 'Scan VIN',
        instruction: 'Point the camera at the VIN QR',
        inputLabel: 'VIN',
        inputPlaceholder: 'Enter VIN',
        maxLength: 17,
        invalidMessage: 'Enter the VIN printed on the vehicle.',
        normalize: normalizeVin,
        resolve: async (vin) => {
          const found = await findVehicle(fleet, vin);
          if (!found) {
            throw new Error(`No vehicle found for VIN ${vin}.`);
          }
          title = `Inspection ${found.licensePlate} ${currentDate()}`;
          const draft = await firstValueFrom(
            drafts.createDraft('inspection', {
              vehicleId: found.id,
              title,
              status: 'InProgress',
            }),
          );
          vehicle = found;
          draftId = draft.id;
          return { context: { vehicle: found, draftId: draft.id, title } satisfies InspectionContext };
        },
      },
      {
        kind: 'photo',
        id: 'photos',
        title: 'Walk-around photos',
        targets: PERIMETERS,
        cameraUnavailableMessage:
          'Camera unavailable. Enter the VIN manually and choose photos from the device.',
        fileBaseName: (targetId) => `inspection-${targetId.toLowerCase()}`,
      },
      reviewStep,
    ],
    persistence: {
      resume: initialDraftId ? () => resumeDraft(initialDraftId) : undefined,
      uploadPhoto: async (stepId, targetId, file, previousImageId, onProgress) => {
        if (!draftId) {
          throw new Error('The inspection draft is not ready.');
        }
        if (previousImageId) {
          await firstValueFrom(drafts.deleteDraftImage('inspection', draftId, previousImageId));
        }
        const image = await firstValueFrom(
          drafts.uploadDraftImage(
            'inspection',
            draftId,
            file,
            targetId as InspectionPerimeter,
            onProgress,
          ),
        );
        return { id: image.id };
      },
      deletePhoto: async (_stepId, _targetId, imageId) => {
        if (!draftId) {
          return;
        }
        await firstValueFrom(drafts.deleteDraftImage('inspection', draftId, imageId));
      },
      complete: async (values: FlowValues) => {
        if (!draftId || !vehicle) {
          throw new Error('The inspection draft is not ready.');
        }
        const notes = readField(values, reviewStep.id, 'notes');
        await firstValueFrom(
          drafts.updateDraft('inspection', draftId, {
            title,
            description: notes.trim() || undefined,
            status: 'Completed',
          }),
        );
        await firstValueFrom(drafts.createFromDraft('inspection', draftId));
      },
      cancel: async () => {
        if (!draftId) {
          cancelled = true;
          return;
        }
        await firstValueFrom(drafts.deleteDraft('inspection', draftId));
        cancelled = true;
      },
    },
    success: {
      title: 'Inspection complete',
      message: () => `${vehicle?.licensePlate ?? ''} · ${PERIMETERS.length} photos · just now`,
      card: () => ({
        title: vehicle?.licensePlate,
        subtitle: 'Inspection saved to vehicle history',
        statusLabel: 'Completed',
      }),
      primaryAction: {
        label: 'Open vehicle',
        icon: 'assets/img/car.png',
        run: openVehicle,
      },
      secondaryAction: {
        label: 'Back to Fleet',
        icon: 'assets/img/close.png',
        run: () => {
          void router.navigate(['/plugins', 'fleet']);
        },
      },
      hint: 'Opening vehicle…',
      autoActionMs: 1600,
      autoAction: openVehicle,
    },
    onExit: () => {
      if (cancelled) {
        void router.navigate(['/plugins', 'fleet']);
        return;
      }
      location.back();
    },
  };
}

async function findVehicle(fleet: FleetDataService, vin: string): Promise<VanPageDto | null> {
  try {
    return await firstValueFrom(fleet.getVanPageByVin(vin));
  } catch (error) {
    if (error instanceof HttpErrorResponse && error.status === 404) {
      return null;
    }
    throw error;
  }
}

function readField(values: FlowValues, stepId: string, fieldId: string): string {
  const stepValues = values[stepId] as Record<string, string> | undefined;
  return stepValues?.[fieldId] ?? '';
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
