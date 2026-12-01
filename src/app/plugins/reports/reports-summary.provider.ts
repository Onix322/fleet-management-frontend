import { computed, inject } from '@angular/core';
import type {
  PluginCapabilityContribution,
  PluginSummary,
  SummaryProvider,
} from '../../plugin-sdk';
import { SUMMARY_CAPABILITY } from '../../plugin-sdk';
import { ReportsDataService } from './inspection-report/reports-data.service';

function createReportsSummaryProvider(): SummaryProvider {
  const data = inject(ReportsDataService);

  const summary = computed<PluginSummary | null>(() => {
    if (!data.hasData()) {
      return null;
    }

    return {
      title: 'Reports',
      icon: 'assets/img/graph-report.png',
      route: '/plugins/reports',
      updatedAt: Date.now(),
      metrics: [
        {
          key: 'reports.total',
          label: 'Reports',
          value: data.reports().length,
          unit: 'Total',
        },
        {
          key: 'reports.damages',
          label: 'Damages',
          value: data.totalDamages(),
          unit: 'Total',
          tone: 'danger',
        },
        {
          key: 'reports.inProgress',
          label: 'In progress',
          value: data.inProgress(),
          unit: 'Reports',
          tone: 'warning',
        },
      ],
    };
  });

  return {
    loading: data.loading,
    version: data.version,
    summary,
    ensureLoaded: () => data.ensureLoaded(),
    refresh: () => data.refresh(),
  };
}

export const reportsSummaryContribution: PluginCapabilityContribution<SummaryProvider> = {
  ref: SUMMARY_CAPABILITY,
  use: createReportsSummaryProvider,
};
