import type {ReportInspection} from '../../models/models';

/**
 * An inspection report together with the URLs its photos can actually be
 * rendered from. The API exposes report photos through a raw-image endpoint,
 * so the data service resolves each image id to a blob object URL first.
 */
export interface ProcessedInspectionReport {
  report: ReportInspection;
  /** Resolved photo URLs, in the same order as `report.images` (loaded only). */
  urls: readonly string[];
}
