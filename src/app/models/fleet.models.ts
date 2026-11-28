export interface Vehicle {
  id: string;
  licensePlate: string;
  vin: string;
  status: 'Active' | 'Workshop' | 'Inactive';
  mileageKm: number;
  ownership: 'Rented' | 'Leasing' | 'Owned';
  /** Optional profile details used by the vehicle profile page. */
  model?: string;
  yearOfConstruction?: number;
  nextTuv?: string;
  damageCount?: number;
  dwrCount?: number;
  dmrCount?: number;
  reportCount?: number;
  photos?: readonly string[];
  damagePhotos?: readonly string[];
}

export interface Alert {
  id: string;
  vehicleId: string;
  licensePlate: string;
  vin: string;
  type: 'ExpiringTUV' | 'NewDamage' | string;
  title: string;
  message: string;
}

export interface Report {
  id: string;
  vehicleId: string;
  licensePlate: string;
  vin: string;
  damageCount: number;
  period: string;
  status: 'New' | 'InProgress' | 'Completed';
  frequency: 'Daily' | 'Weekly' | 'Monthly';
  startDate: string;
  endDate: string;
  /** Single image kept for backwards compatibility. */
  imageUrl?: string;
  /** All images available for the report carousel. */
  imageUrls?: string[];
}