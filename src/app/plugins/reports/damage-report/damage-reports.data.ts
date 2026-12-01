import type { DamageReport } from '../../../models/damage.models';

/**
 * Temporary fleet-wide fixtures until the damage endpoints exist. The shape
 * matches `DamageReport`, so the page never needs to change when the data
 * source becomes HTTP.
 */
export const DAMAGE_REPORTS: readonly DamageReport[] = [
  {
    id: 'd1',
    vehicleId: 'v1',
    licensePlate: 'M AZ 2833',
    vin: 'WI123JSIDPWE23334',
    occurredAt: null,
    reportedAt: new Date(2026, 10, 14).getTime(),
    reportedBy: 'A. Pop',
    mileage: 124300,
    side: 'RIGHT',
    description: 'Scratch on the rear right door, paint chipped.',
    status: 'NEW',
    imageUrls: ['assets/img/full-image.png', 'assets/img/full-image.png'],
  },
  {
    id: 'd2',
    vehicleId: 'v1',
    licensePlate: 'M AZ 2833',
    vin: 'WI123JSIDPWE23334',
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
    id: 'd3',
    vehicleId: 'v2',
    licensePlate: 'CJ 12 FLE',
    vin: 'W12JDFJ034SF23232',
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
  {
    id: 'd4',
    vehicleId: 'v3',
    licensePlate: 'B 09 TRK',
    vin: 'W12JDFJ034SF99887',
    occurredAt: null,
    reportedAt: new Date(2026, 8, 9).getTime(),
    reportedBy: 'D. Stan',
    mileage: 98760,
    side: 'REAR',
    description: 'Rear door does not close flush.',
    status: 'CHARGED',
    imageUrls: ['assets/img/full-image.png'],
  },
];
