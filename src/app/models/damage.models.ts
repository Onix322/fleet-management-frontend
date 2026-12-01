import type { InspectionPerimeter } from './fleet.models';

/**
 * Lifecycle of a damage report once it reaches the fleet office.
 */
export type DamageStatus = 'NEW' | 'ACKNOWLEDGED' | 'REPAIRED' | 'CHARGED';

/**
 * A single damage, kept separate from the periodic inspection reports.
 *
 * A damage is event-driven and can be reported at any time, with or without
 * an inspection session, so it never belongs to an inspection. `occurredAt`
 * is nullable because drivers often notice the damage later.
 *
 * The contract is provisional: the backend types are still being defined, so
 * only the fields the UI already needs are modelled here.
 */
export interface DamageReport {
  id: string;
  vehicleId: string;
  /** Denormalised vehicle identity so a fleet-wide list can lead with it. */
  licensePlate: string;
  vin: string;
  /** When the damage happened, if it is known. */
  occurredAt: number | null;
  /** When the driver/office reported it. Always known. */
  reportedAt: number;
  reportedBy: string;
  mileage: number;
  side: InspectionPerimeter;
  description: string;
  status: DamageStatus;
  /** One report can hold several photos of the same damage. */
  imageUrls: readonly string[];
}
