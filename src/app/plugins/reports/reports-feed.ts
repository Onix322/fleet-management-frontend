import { Signal } from '@angular/core';
import { Unsubscribable } from 'rxjs';
import {createCapability} from '../../plugin-sdk';
import {ImageReportEntity, LocalDateTime, ReportInspection, VehicleDto, VehicleEntity} from '../../models/models';
import {ProcessedInspectionReport} from './models';

export type {ProcessedInspectionReport} from './models';

export interface InspectionReportItem {
  id: string;
  vehicle: VehicleDto | null;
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

export const INSPECTION_REPORT_FEED_CAPABILITY = createCapability<InspectionReportFeedProvider>('inspection.report.feed', 2);
