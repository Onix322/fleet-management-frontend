import { inject } from '@angular/core';
import {
  INSPECTION_REPORT_FEED_CAPABILITY,
  InspectionReportFeedProvider,
} from '../../../models/inspection-feed';
import { InspectionReportsDataService } from './inspection-reports-data.service';
import { PluginCapabilityContribution } from '../../../plugin-sdk';

/**
 * Exposes the fleet-wide inspection-report feed to other plugins (the vehicle
 * page is the first consumer). The provider is created lazily, inside the
 * platform injector, so it can inject this plugin's own service.
 */
function createInspectionReportFeedProvider(): InspectionReportFeedProvider {
  const data = inject(InspectionReportsDataService);

  return {
    loading: data.loading,
    version: data.version,
    reports: data.processedReports,
    ensureLoaded: () => data.ensureLoaded(),
    refresh: () => data.refresh(),
  };
}

export const inspectionReportFeedContribution: PluginCapabilityContribution<InspectionReportFeedProvider> = {
  ref: INSPECTION_REPORT_FEED_CAPABILITY,
  use: createInspectionReportFeedProvider,
};
