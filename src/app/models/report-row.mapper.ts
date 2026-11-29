import type { ExpandableRowModel, RowCell } from '../plugin-sdk';
import type { Report } from './fleet.models';

const FALLBACK_IMAGE = 'assets/img/full-image.png';

/** Human-readable label for the report status. */
export function reportStatusLabel(report: Report): string {
  return report.status === 'InProgress' ? 'In Progress' : report.status;
}

/**
 * Projects the API contract into the generic SDK row model.
 *
 * Lives next to the contract (not in the SDK) so the dev kit stays free of
 * fleet-specific types, and every consumer formats the report the same way.
 */
export function toReportExpandableRow(
  report: Report,
  primary: 'vehicle' | 'period' = 'vehicle',
): ExpandableRowModel {
  const status = reportStatusLabel(report);

  const cells: RowCell[] = [
    primary === 'period'
      ? { primary: report.period }
      : { primary: report.licensePlate, secondary: report.vin },
    { primary: `${report.damageCount} Damages` },
    { primary: report.frequency },
    { primary: status, align: 'end', chevron: true },
  ];

  const images = report.imageUrls?.filter(Boolean) ?? [];

  return {
    cells,
    title: report.licensePlate,
    subtitle: report.vin,
    meta: report.frequency,
    metaDetail: `(${report.damageCount} Damages)`,
    note: report.period,
    statusLabel: status,
    images: images.length > 0 ? images : [report.imageUrl || FALLBACK_IMAGE],
  };
}
