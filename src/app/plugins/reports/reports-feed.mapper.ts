import {ReportInspection} from '../../models/models';
import {InspectionReportItem} from './reports-feed';

/**
 * Projects the owner's `ReportDamage` DTO into the SDK contract exchanged with
 * consumers, so the SDK never depends on the application models.
 */
export function toInspectionReportItem(report: ReportInspection): InspectionReportItem {
  const vehicle = report.vehicle;

  return {
    id: report.id,
    vehicle: vehicle ?? null,
    vehicleLabel: vehicle
      ? `${vehicle.brand}${vehicle.model ? ` ${vehicle.model}` : ''}`
      : 'Unknown vehicle',
    title: report.title,
    description: report.description,
    status: report.status,
    reportedAt: report.createdAt,
    updatedAt: report.updatedAt,
    images: report.images
  };
}
