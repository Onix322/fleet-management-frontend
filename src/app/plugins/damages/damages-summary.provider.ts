import { computed, inject } from '@angular/core';
import type {
  PluginCapabilityContribution,
  PluginSummary,
  SummaryProvider,
} from '../../plugin-sdk';
import { SUMMARY_CAPABILITY } from '../../plugin-sdk';
import { DamageReportsDataService } from './damage-reports-data.service';

/**
 * Projects the damage feed into the platform summary contract.
 * Only this plugin knows that damage data exists; consumers see a summary.
 */
function createDamagesSummaryProvider(): SummaryProvider {
  const data = inject(DamageReportsDataService);

  const summary = computed<PluginSummary | null>(() => {
    if (!data.hasData()) {
      return null;
    }

    return {
      title: 'Damages',
      icon: 'assets/img/damage.svg',
      route: '/plugins/damages',
      updatedAt: Date.now(),
      metrics: [
        { key: 'damages.total', label: 'Damages', value: data.totalDamages(), unit: 'Total' },
        {
          key: 'damages.new',
          label: 'New',
          value: data.newCount(),
          unit: 'Damages',
          tone: 'warning',
        },
        {
          key: 'damages.repaired',
          label: 'Repaired',
          value: data.repaired(),
          unit: 'Damages',
          tone: 'positive',
        },
        {
          key: 'damages.total',
          label: 'Repaired',
          value: data.totalDamages(),
          unit: 'Damages',
          tone: 'positive',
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

export const damagesSummaryContribution: PluginCapabilityContribution<SummaryProvider> = {
  ref: SUMMARY_CAPABILITY,
  use: createDamagesSummaryProvider,
};
