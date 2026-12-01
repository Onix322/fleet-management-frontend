import type { ExpandableRowModel, RowCell } from '../plugin-sdk';
import type { InspectionPerimeter } from './fleet.models';
import type { DamageReport, DamageStatus } from './damage.models';

const FALLBACK_IMAGE = 'assets/img/full-image.png';

const SIDE_LABELS: Record<InspectionPerimeter, string> = {
  FRONT_LEFT: 'Front left',
  FRONT: 'Front',
  FRONT_RIGHT: 'Front right',
  RIGHT: 'Right',
  REAR_RIGHT: 'Rear right',
  REAR: 'Rear',
  REAR_LEFT: 'Rear left',
  LEFT: 'Left',
};

const STATUS_LABELS: Record<DamageStatus, string> = {
  NEW: 'New',
  ACKNOWLEDGED: 'Acknowledged',
  REPAIRED: 'Repaired',
  CHARGED: 'Charged',
};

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

/** Short, locale-independent date (14 Nov 2026). */
export function damageDate(ms: number): string {
  const date = new Date(ms);
  return `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function damageSideLabel(side: InspectionPerimeter): string {
  return SIDE_LABELS[side];
}

export function damageStatusLabel(status: DamageStatus): string {
  return STATUS_LABELS[status];
}

export function damageMileage(mileage: number): string {
  return `${mileage.toLocaleString('en-US')} km`;
}

/**
 * Projects a damage into the generic SDK row model.
 *
 * The whole layout, animation and media gallery come from the SDK; only the
 * formatting of this domain lives here. The collapsed row carries the details
 * a user scans without opening it; the expanded panel adds the description and
 * every photo of the damage.
 */
export function toDamageExpandableRow(
  damage: DamageReport,
  primary: 'side' | 'vehicle' = 'side',
): ExpandableRowModel {
  const side = damageSideLabel(damage.side);
  const status = damageStatusLabel(damage.status);
  const reported = damageDate(damage.reportedAt);
  const mileage = damageMileage(damage.mileage);

  const cells: RowCell[] =
    primary === 'vehicle'
      ? [
          { primary: damage.licensePlate, secondary: damage.vin },
          { primary: `${side} damage`, secondary: damage.description || undefined },
          { primary: reported },
          { primary: status, align: 'end', chevron: true },
        ]
      : [
          { primary: `${side} damage`, secondary: damage.description || undefined },
          { primary: reported, secondary: 'Reported' },
          { primary: mileage },
          { primary: status, align: 'end', chevron: true },
        ];

  const filtered = damage.imageUrls.filter(Boolean);
  const images = filtered.length > 0 ? filtered : [FALLBACK_IMAGE];

  return {
    cells,
    title: primary === 'vehicle' ? damage.licensePlate : `${side} damage`,
    subtitle: primary === 'vehicle' ? `${side} · ${mileage}` : mileage,
    meta: reported,
    metaDetail: `(reported by ${damage.reportedBy})`,
    note: damage.description,
    statusLabel: status,
    thumbnail: images[0],
    thumbnailAlt: `${side} damage photo`,
    images,
  };
}
