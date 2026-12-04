import type { ExpandableRowModel, RowCell } from '../../../plugin-sdk';
import type { DamageItem } from '../../../plugin-sdk';

const FALLBACK_IMAGE = 'assets/img/full-image.png';

const STATUS_LABELS: Record<string, string> = {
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
export function damageDate(ms: number | null): string {
  if (ms == null) {
    return '—';
  }

  const date = new Date(ms);
  return `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function damageStatusLabel(status: string | null): string {
  if (!status) {
    return '—';
  }

  return STATUS_LABELS[status] ?? status;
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
  damage: DamageItem,
  primary: 'damage' | 'vehicle' = 'damage',
): ExpandableRowModel {
  const status = damageStatusLabel(damage.status);
  const reported = damageDate(damage.reportedAt);
  const type = damage.type ?? 'Damage';

  const cells: RowCell[] =
    primary === 'vehicle'
      ? [
          { primary: damage.vehicleLabel, secondary: type },
          {
            primary: damage.title,
            secondary: damage.description ?? undefined,
          },
          { primary: reported },
          { primary: status, align: 'end', chevron: true },
        ]
      : [
          {
            primary: damage.title,
            secondary: damage.description ?? undefined,
          },
          { primary: reported, secondary: 'Reported' },
          { primary: damage.vehicleLabel },
          { primary: status, align: 'end', chevron: true },
        ];

  const filtered = damage.photos.filter(Boolean);
  const images = filtered.length > 0 ? filtered : [FALLBACK_IMAGE];

  return {
    cells,
    title: primary === 'vehicle' ? damage.vehicleLabel : damage.title,
    subtitle:
      primary === 'vehicle'
        ? `${damage.title} · ${damage.vehicleLabel}`
        : damage.vehicleLabel,
    meta: reported,
    metaDetail: `(${type})`,
    note: damage.description ?? undefined,
    statusLabel: status,
    thumbnail: images[0],
    thumbnailAlt: `${damage.title} photo`,
    images,
  };
}
