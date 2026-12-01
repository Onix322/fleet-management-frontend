export type OwnershipType = 'OWNED' | 'RENTED' | 'FINANCED' | 'LEASED';
export type OperationalStatus = 'ACTIVE' | 'INACTIVE' | 'STANDBY' | 'WORKSHOP';
export type InspectionPerimeter = "LEFT" | "FRONT_LEFT" | "FRONT"| "FRONT_RIGHT" | "RIGHT" | "REAR_RIGHT" | "REAR" | "REAR_LEFT";

export interface ImageProfile {
  id: string;        // UUID
  path: string;
  name: string;
  inspectionPerimeter: InspectionPerimeter;
}

export interface VanSummary {
  id: string;                 // UUID
  licensePlate: string;
  vin: string;
  ownershipType: OwnershipType;
  totalMileage: number;
  operationalStatus: OperationalStatus;
}

export interface VehicleDetails {
  brand: string;
  model: string | null;
  constructionYear: number; // epoch ms
  ownType: OwnershipType;
  registrationDate: number;  // epoch ms
  totalMileage: number | null;
}

export interface VanPageDto {
  id: string;                          // UUID
  licensePlate: string;
  vin: string;
  status: OperationalStatus;
  details: VehicleDetails;
  lastPTI: number;
  profileImages: ImageProfile[];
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
