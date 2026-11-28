import { computed, inject } from '@angular/core';
import type {
  PluginCapabilityContribution,
  PluginSummary,
  SummaryProvider,
} from '../../plugin-sdk';
import { SUMMARY_CAPABILITY } from '../../plugin-sdk';
import { AlertsDataService } from './alerts-data.service';

function createAlertsSummaryProvider(): SummaryProvider {
  const data = inject(AlertsDataService);

  const summary = computed<PluginSummary | null>(() => {
    if (!data.hasData()) {
      return null;
    }

    return {
      title: 'Alerts',
      icon: 'assets/img/notifications.png',
      route: '/plugins/alerts',
      updatedAt: Date.now(),
      metrics: [
        {
          key: 'alerts.total',
          label: 'Open alerts',
          value: data.alerts().length,
          unit: 'Total',
        },
        {
          key: 'alerts.tuv',
          label: 'Expiring TÜV',
          value: data.expiringTuv(),
          unit: 'Vehicles',
          tone: 'warning',
        },
        {
          key: 'alerts.damages',
          label: 'New damages',
          value: data.newDamages(),
          unit: 'Alerts',
          tone: 'danger',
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

export const alertsSummaryContribution: PluginCapabilityContribution<SummaryProvider> = {
  ref: SUMMARY_CAPABILITY,
  use: createAlertsSummaryProvider,
};
