import type { DamageReport } from '../../models/damage.models';

/**
 * Temporary fixtures until the damage endpoints exist. Shape and ids follow
 * the provisional `DamageReport` contract so swapping this for an HTTP call
 * does not touch the UI.
 */
export function mockDamages(
  vehicleId: string,
  licensePlate: string,
  vin: string,
): readonly DamageReport[] {
  return [
    {
      id: `${vehicleId}-d1`,
      vehicleId,
      licensePlate,
      vin,
      occurredAt: null,
      reportedAt: new Date(2026, 10, 14).getTime(),
      reportedBy: 'A. Pop',
      mileage: 124300,
      side: 'RIGHT',
      description: 'Scratch on the rear right door, paint chipped.',
      status: 'NEW',
      imageUrls: [
        'assets/img/full-image.png',
        'assets/img/full-image.png',
      ],
    },
    {
      id: `${vehicleId}-d2`,
      vehicleId,
      licensePlate,
      vin,
      occurredAt: new Date(2026, 9, 2).getTime(),
      reportedAt: new Date(2026, 9, 3).getTime(),
      reportedBy: 'M. Ionescu',
      mileage: 121980,
      side: 'FRONT',
      description: 'Cracked front bumper after a parking hit.',
      status: 'ACKNOWLEDGED',
      imageUrls: ['assets/img/full-image.png'],
    },
    {
      id: `${vehicleId}-d3`,
      vehicleId,
      licensePlate,
      vin,
      occurredAt: new Date(2026, 6, 21).getTime(),
      reportedAt: new Date(2026, 6, 21).getTime(),
      reportedBy: 'A. Pop',
      mileage: 118450,
      side: 'REAR_LEFT',
      description: 'Dent on the rear left panel.',
      status: 'REPAIRED',
      imageUrls: [
        'assets/img/full-image.png',
        'assets/img/full-image.png',
        'assets/img/full-image.png',
      ],
    },
  ];
}
