import { Signal } from '@angular/core';
import { Unsubscribable } from 'rxjs';
import { createCapability } from '../plugin-sdk';
import { ImageReportEntity, LocalDateTime, ReportInspection, ReportVehicleDto } from './models';

/**
 * An inspection report together with the URLs its photos can actually be
 * rendered from. The API exposes report photos through a raw-image endpoint,
 * so the data service resolves each image id to a blob object URL first.
 */
export interface ProcessedInspectionReport {
  report: ReportInspection;
  /** Resolved photo URLs, in the same order as `report.images` (loaded only). */
  urls: readonly string[];
}

export interface InspectionReportItem {
  id: string;
  vehicle: ReportVehicleDto | null;
  vehicleLabel: string;
  title: string;
  description: string | null;
  status: string | null;
  reportedAt: LocalDateTime | null;
  updatedAt: LocalDateTime | null;
  images: ImageReportEntity[];
}

export interface InspectionReportFeedProvider {
  readonly loading: Signal<boolean>;
  readonly version: Signal<number>;
  readonly reports: Signal<readonly ProcessedInspectionReport[]>;

  ensureLoaded(): void;

  refresh(): Unsubscribable;
}

export const INSPECTION_REPORT_FEED_CAPABILITY =
  createCapability<InspectionReportFeedProvider>('inspection.report.feed', 2);
