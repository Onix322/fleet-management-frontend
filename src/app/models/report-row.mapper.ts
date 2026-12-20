import type { ExpandableRowModel, RowCell } from '../plugin-sdk';
import type { LocalDateTime, ReportInspection } from './models';
import type { ProcessedInspectionReport } from './inspection-feed';

const FALLBACK_IMAGE = 'assets/img/full-image.png';

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** Short, locale-independent date for a `LocalDateTime` response tuple. */
export function reportDate(value: LocalDateTime | null): string {
  if (!value || value.length < 3) {
    return '—';
  }

  const [year, month, day] = value;
  return `${String(day).padStart(2, '0')} ${MONTHS[month - 1]} ${year}`;
}

/** The inspection window, derived from the report timestamps. */
export function reportPeriod(report: ReportInspection): string {
  const created = reportDate(report.createdAt);
  const updated = reportDate(report.updatedAt);

  if (created === updated) {
    return created;
  }

  return `${created} – ${updated}`;
}

/** Human-readable label for the report status. */
export function reportStatusLabel(report: ReportInspection): string {
  if (!report.status) {
    return '—';
  }

  return report.status === 'InProgress' ? 'In Progress' : report.status;
}

/**
 * Projects the API inspection-report contract into the generic SDK row model.
 *
 * Lives next to the contract (not in the SDK) so the dev kit stays free of
 * fleet-specific types, and every consumer formats the report the same way.
 */
export function toReportExpandableRow(
  processedReport: ProcessedInspectionReport,
  primary: 'vehicle' | 'period' = 'vehicle',
): ExpandableRowModel {
  const report = processedReport.report;
  const images = processedReport.urls;

  const status = reportStatusLabel(report);
  const period = reportPeriod(report);
  const vehicle = report.vehicle;

  const vehicleLabel = vehicle?.licensePlate ?? '';

  const cells: RowCell[] =
    primary === 'period'
      ? [
          { primary: period },
          { primary: report.title },
          { primary: vehicleLabel, secondary: vehicle?.vin ?? undefined },
          { primary: status, align: 'end', chevron: true },
        ]
      : [
          { primary: vehicleLabel, secondary: vehicle?.vin ?? undefined },
          { primary: report.title, secondary: report.description ?? undefined },
          { primary: period },
          { primary: status, align: 'end', chevron: true },
        ];

  const media = images.length > 0 ? images : [FALLBACK_IMAGE];

  return {
    cells,
    title: vehicleLabel,
    subtitle: vehicle?.vin ?? undefined,
    metaDetail: `${report.title} (${status})`,
    note: `${period} | ${report.description}`,
    statusLabel: status,
    thumbnail: media[0],
    thumbnailAlt: `${report.title} photo`,
    images: media,
  };
}
