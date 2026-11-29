import { Alert } from '../../models/fleet.models';

export const ALERTS: readonly Alert[] = [
  {
    id: '1',
    vehicleId: 'v1',
    licensePlate: 'M AZ 2833',
    vin: 'W12JDFJ034SF23232',
    type: 'ExpiringTUV',
    title: 'Alert',
    message: 'Expiring TUV',
  },
  {
    id: '2',
    vehicleId: 'v2',
    licensePlate: 'M AZ 2833',
    vin: 'W12JDFJ034SF23232',
    type: 'NewDamage',
    title: 'Alert',
    message: 'New DAMAGE reported',
  },
];
