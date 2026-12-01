import type { DamageItem } from '../plugin-sdk';
import type { DamageReport, DamageStatus } from './damage.models';
import type { InspectionPerimeter } from './fleet.models';

/**
 * Maps the SDK damage contract back into the fleet domain model.
 *
 * The SDK owns a domain-free projection (`DamageItem`) so it never depends on
 * `models/`; a consumer that works with `DamageReport` converts at the edge.
 */
export function toDamageReport(damage: DamageItem): DamageReport {
  return {
    id: damage.id,
    vehicleId: damage.vehicleId,
    licensePlate: damage.plate,
    vin: damage.vin,
    occurredAt: damage.occurredAt,
    reportedAt: damage.reportedAt,
    reportedBy: damage.reportedBy,
    mileage: damage.mileage,
    side: damage.side as InspectionPerimeter,
    description: damage.description,
    status: damage.status as DamageStatus,
    imageUrls: damage.photos,
  };
}
