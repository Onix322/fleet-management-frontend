/**
 * Contract types for the Fleet Management API.
 *
 * Conventions:
 * - IDs are UUID strings.
 * - Responses serialize dates as numbers: `java.sql.Date` as epoch millis,
 *   `LocalDateTime` as `[year, month, day, hour, minute, second, nano]`.
 * - Requests accept ISO strings: `"2020-06-01"` and `"2026-12-02T10:00:00"`.
 * - No authentication is required.
 */

// ---------------------------------------------------------------------------
// Scalars & enums
// ---------------------------------------------------------------------------

export type UUID = string;

/** `java.sql.Date` in a response (epoch milliseconds). */
export type SqlDate = number;

/** `java.sql.Date` in a request: `"YYYY-MM-DD"`. */
export type SqlDateInput = string;

/** `LocalDateTime` in a response: `[year, month, day, hour, minute, second, nano]`. */
export type LocalDateTime = number[];

/** `LocalDateTime` in a request: `"YYYY-MM-DDTHH:mm:ss"`. */
export type LocalDateTimeInput = string;

export type OperationalStatus = 'ACTIVE' | 'INACTIVE' | 'STANDBY' | 'WORKSHOP';

export type OwnershipType = 'OWNED' | 'RENTED' | 'FINANCED' | 'LEASED';

export type InspectionPerimeter =
  | 'FRONT'
  | 'FRONT_LEFT'
  | 'FRONT_RIGHT'
  | 'LEFT'
  | 'RIGHT'
  | 'REAR'
  | 'REAR_LEFT'
  | 'REAR_RIGHT';

// ---------------------------------------------------------------------------
// Images
// ---------------------------------------------------------------------------

/** Full image profile, as returned by `GET /image/profile/{id}`. */
export interface ImageProfileDto {
  id: UUID;
  /** URI, e.g. `"file:///tmp/fleet/van-front.jpg"`. */
  path: string;
  name: string;
  inspectionPerimeter: InspectionPerimeter;
  aspectRatioHeight: number;
  aspectRatioWidth: number;
  height: number;
  width: number;
}

/** Lightweight image profile, returned by create/update and `GET /image/profile/all`. */
export interface ImageSummaryDto {
  id: UUID;
  path: string;
  inspectionPerimeter: InspectionPerimeter;
}

/** Image reference used inside report payloads. */
export interface ImageReportDto {
  id: UUID;
}

/** Body for `POST /image/profile/create`. */
export interface ImageProfileCreateDto {
  path: string;
  vehicleId: UUID;
  inspectionPerimeter: InspectionPerimeter;
  aspectRatioHeight: number;
  aspectRatioWidth: number;
  height: number;
  width: number;
}

/** Body for `PUT /image/profile/{id}` (partial update). */
export interface ImageProfileUpdateDto {
  path?: string;
}

// ---------------------------------------------------------------------------
// Vehicle — /vehicle/van
// ---------------------------------------------------------------------------

/** Vehicle payload used inside report requests (only `id` is required there). */
export interface VehicleDto {
  id?: UUID;
  brand?: string;
  model?: string;
  constructionYear?: SqlDateInput;
  ownType?: OwnershipType;
  registrationDate?: SqlDateInput;
  totalMileage?: number;
  operationalStatus?: OperationalStatus;
  licensePlate?: string;
  images?: ImageProfileDto[];
}

/** Image entry sent when creating/updating a van. */
export interface VanImageDto {
  path: string;
  name?: string;
  inspectionPerimeter: InspectionPerimeter;
}

// ---------------------------------------------------------------------------
// Draft — /draft (vehicle creation flow)
// ---------------------------------------------------------------------------

/** Body for `PATCH /draft/{draftId}` (autosave; partial update). */
export interface VanDraftUpdateDto {
  vin?: string;
  lastPTI?: SqlDateInput;
  licensePlate?: string;
  brand?: string;
  model?: string;
  constructionYear?: SqlDateInput;
  ownType?: OwnershipType;
  registrationDate?: SqlDateInput;
  totalMileage?: number;
  operationalStatus?: OperationalStatus;
}

/** Image uploaded to a draft through `POST /draft/{draftId}/images`. */
export interface VanDraftImageDto {
  id: UUID;
  path?: string;
  name?: string;
  inspectionPerimeter: InspectionPerimeter;
  width?: number;
  height?: number;
  aspectRatioWidth?: number;
  aspectRatioHeight?: number;
}

/** Response of `POST /draft/create`. */
export interface VanDraftCreatedDto {
  id: UUID;
  draftStatus: string;
}

/** Response of `PATCH /draft/{draftId}`. */
export interface VanDraftUpdatedDto extends VanDraftUpdateDto {
  id: UUID;
  draftStatus: string;
  images: VanDraftImageDto[];
}

/** Item of `GET /draft/all` and response of `GET /draft/{draftId}`. */
export interface VanDraftDto extends VanDraftUpdateDto {
  id: UUID;
  draftStatus: string;
  images: VanDraftImageDto[];
}

/** Body for `PUT /vehicle/van/{id}` (partial update; null fields are ignored). */
export interface VanUpdateDto {
  id?: UUID;
  vin?: string;
  lastPTI?: SqlDateInput;
  licensePlate?: string;
  brand?: string;
  model?: string;
  constructionYear?: SqlDateInput;
  ownType?: OwnershipType;
  registrationDate?: SqlDateInput;
  totalMileage?: number;
  images?: VanImageDto[];
}

/** Response of `POST /vehicle/van/from-draft/{draftId}` and `PUT /vehicle/van/{id}`. */
export interface VehicleMotorizedDto {
  id: UUID;
  vin: string;
  lastPTI: SqlDate | null;
  licensePlate: string;
  brand: string;
  model: string | null;
  constructionYear: SqlDate | null;
  ownType: OwnershipType;
  registrationDate: SqlDate | null;
  totalMileage: number | null;
  operationalStatus: OperationalStatus;
  images: ImageSummaryDto[];
}

/** Item of `GET /vehicle/van/all`. */
export interface VanGetAllDto {
  id: UUID;
  licensePlate: string;
  vin: string;
  ownershipType: OwnershipType;
  totalMileage: number | null;
  operationalStatus: OperationalStatus;
}

/** Response of `GET /vehicle/van/{id}`. */
export interface VanPageDto {
  id: UUID;
  licensePlate: string;
  vin: string;
  status: OperationalStatus;
  brand: string;
  model: string | null;
  constructionYear: SqlDate | null;
  ownType: OwnershipType;
  registrationDate: SqlDate | null;
  totalMileage: number | null;
  lastPTI: SqlDate | null;
  profileImages: ImageProfileDto[];
}

// ---------------------------------------------------------------------------
// ReportVehicle — /report
// ---------------------------------------------------------------------------

/** Vehicle summary embedded in `ReportSummaryDto` / report entities. */
export interface ReportVehicleDto {
  vehicleId: UUID;
  totalMileage: number | null;
  licensePlate: string | null;
  vin: string | null;
}

// ---------------------------------------------------------------------------
// Reports — /report
// ---------------------------------------------------------------------------

/** Body for `PUT /report/{id}` (partial update). */
export interface ReportUpdateDto {
  title?: string;
  description?: string;
  createdAt?: LocalDateTimeInput;
  updatedAt?: LocalDateTimeInput;
  status?: string;
  images?: ImageReportDto[];
  vehicle?: VehicleDto;
}

/** Response of `POST /report/from-draft/{id}`, `POST /report/damage/from-draft/{id}` and report update. */
export interface ReportSummaryDto {
  id: UUID;
  title: string;
  description: string | null;
  createdAt: LocalDateTime | null;
  updatedAt: LocalDateTime | null;
  status: string | null;
  images: ImageReportDto[];
  vehicle: ReportVehicleDto;
}

// ---------------------------------------------------------------------------
// Draft report — /draft/report/{damage|inspection}
// ---------------------------------------------------------------------------

/** Image on a report draft (inside draft responses). */
export interface DraftReportImageDto {
  id: UUID;
  path?: string;
  name?: string;
  inspectionPerimeter: InspectionPerimeter;
  width?: number;
  height?: number;
  aspectRatioWidth?: number;
  aspectRatioHeight?: number;
}

/** Body for `POST /draft/report/{kind}/create` and `PATCH .../{id}` (partial update). */
export interface DraftReportDto {
  title?: string;
  description?: string;
  status?: string;
  vehicleId?: UUID;
}

/** Item of `GET /draft/report/{kind}/all` and response of create/get/update. */
export interface DraftReportGetDto {
  id: UUID;
  title: string | null;
  description: string | null;
  status: string | null;
  vehicleId: UUID | null;
  draftStatus: string;
  /** `java.time.Instant` serialized as epoch seconds with fraction. */
  createdAt?: number | null;
  images: DraftReportImageDto[];
}

// ---------------------------------------------------------------------------
// Entity responses (GET /report/all, GET /report/{id}, GET /report/damage/all)
// ---------------------------------------------------------------------------

/**
 * Image as embedded in entity responses.
 *
 * Entity responses may nest the parent `report`, which in turn nests `vehicle`.
 * Use only the fields the UI needs to avoid walking the whole graph.
 */
export interface ImageReportEntity {
  id: UUID;
  reportId: UUID | null;
  path: string | null;
  name: string | null;
  inspectionPerimeter: InspectionPerimeter | null;
  width: number | null;
  height: number | null;
  aspectRatioHeight: number | null;
  aspectRatioWidth: number | null;
  report?: ReportInspection | ReportDamage;
}

/** Vehicle as embedded in entity responses. */
export interface VehicleEntity {
  id: UUID;
  operationalStatus: OperationalStatus;
  brand: string;
  model: string | null;
  constructionYear: SqlDate | null;
  ownType: OwnershipType;
  registrationDate: SqlDate | null;
  totalMileage: number | null;
  licensePlate: string | null;
  images: ImageProfileDto[];
  reportInspections: ReportInspection[];
  reportDamages: ReportDamage[];
}

/** Inspection report entity (`GET /report/all`, `GET /report/{id}`). */
export interface ReportInspection {
  id: UUID;
  title: string;
  description: string | null;
  createdAt: LocalDateTime | null;
  updatedAt: LocalDateTime | null;
  status: string | null;
  images: ImageReportEntity[];
  vehicle: ReportVehicleDto | null;
}

/** Damage report entity (`GET /report/damage/all`). */
export interface ReportDamage {
  id: UUID;
  title: string;
  description: string | null;
  createdAt: LocalDateTime | null;
  updatedAt: LocalDateTime | null;
  status: string | null;
  images: ImageReportEntity[];
  vehicle: ReportVehicleDto | null;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Shape returned by the API for any `4xx`/`5xx` response. */
export interface ApiError {
  code: number;
  reason: string;
  message: string;
}
