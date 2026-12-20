import type { DamageItem } from '../../../plugin-sdk';
import type { LocalDateTime, ReportDamage } from '../../../models/models';

/** `LocalDateTime` response tuple → epoch milliseconds. */
function toEpoch(value: LocalDateTime | null): number | null {
  if (!value || value.length < 3) {
    return null;
  }

  const [year, month, day, hour = 0, minute = 0, second = 0, nano = 0] = value;
  return new Date(year, month - 1, day, hour, minute, second, Math.floor(nano / 1e6)).getTime();
}

/**
 * Projects the owner's `ReportDamage` DTO into the SDK contract exchanged with
 * consumers, so the SDK never depends on the application models.
 *
 * `photos` is supplied by the data service once it has resolved the raw-image
 * endpoint into object URLs; without it the API paths are used as a fallback.
 */
export function toDamageItem(
  report: ReportDamage,
  photos?: readonly string[],
): DamageItem {
  const vehicle = report.vehicle;
  const vehicleLabel = vehicle
    ? [vehicle.licensePlate, vehicle.vin]
        .filter((value): value is string => Boolean(value))
        .join(' · ')
    : '';

  return {
    id: report.id,
    vehicleId: vehicle?.vehicleId ?? null,
    vehicleLabel: vehicleLabel || 'Unknown vehicle',
    title: report.title,
    description: report.description,
    type: null,
    status: report.status,
    reportedAt: toEpoch(report.createdAt),
    updatedAt: toEpoch(report.updatedAt),
    photos:
      photos ??
      (report.images ?? [])
        .map((image) => image.path)
        .filter((path): path is string => Boolean(path)),
  };
}
