import { computed, inject } from '@angular/core';
import type {
  PluginCapabilityContribution,
  PluginSummary,
  SummaryProvider,
} from '../../plugin-sdk';
import { SUMMARY_CAPABILITY } from '../../plugin-sdk';
import { FleetDataService } from './fleet-page/fleet-data.service';

/**
 * Projects the fleet store into the platform summary contract.
 * Only this file knows that fleet data exists; consumers see a summary.
 */
function createFleetSummaryProvider(): SummaryProvider {
  const data = inject(FleetDataService);

  const summary = computed<PluginSummary | null>(() => {
    if (!data.hasData()) {
      return null;
    }

    const vehicles = data.vehicles();
    const total = vehicles.length;
    const damages = vehicles.reduce(
      (sum, vehicle) => 0,
      0,
    );

    return {
      title: 'Fleet',
      icon: 'assets/img/camera.png',
      route: '/plugins/fleet',
      updatedAt: Date.now(),
      metrics: [
        { key: 'fleet.total', label: 'Vehicles', value: total, unit: 'Total' },
        {
          key: 'fleet.active',
          label: 'Active',
          value: data.active(),
          unit: 'Vehicles',
          tone: 'positive',
        },
        {
          key: 'fleet.workshop',
          label: 'In workshop',
          value: data.workshop(),
          unit: 'Vehicles',
          tone: 'warning',
        },
        {
          key: 'fleet.averageDamage',
          label: 'Avg. damages',
          value: total > 0 ? Math.round((damages / total) * 10) / 10 : 0,
          unit: 'Per vehicle',
        },
      ],
    };
  });

  return {
    loading: data.loadingVans,
    version: data.version,
    summary,
    ensureLoaded: () => data.ensureLoadedSummaryVans(),
    refresh: () => data.refreshSummaryVans(),
  };
}

export const fleetSummaryContribution: PluginCapabilityContribution<SummaryProvider> = {
  ref: SUMMARY_CAPABILITY,
  use: createFleetSummaryProvider,
};
