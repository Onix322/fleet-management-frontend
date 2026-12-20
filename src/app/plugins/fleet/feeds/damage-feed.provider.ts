import { computed, inject } from '@angular/core';
import type {
  DamageFeedProvider,
  PluginCapabilityContribution,
} from '../../../plugin-sdk';
import { DAMAGE_FEED_CAPABILITY } from '../../../plugin-sdk';
import { DamageReportsDataService } from './damage-reports-data.service';
import { toDamageItem } from './damage-feed.mapper';

/**
 * Exposes the fleet-wide damage feed to other plugins (the vehicle page is the
 * first consumer). The provider is created lazily, inside the platform
 * injector, so it can inject this plugin's own service.
 */
function createDamageFeedProvider(): DamageFeedProvider {
  const data = inject(DamageReportsDataService);

  return {
    loading: data.loading,
    version: data.version,
    damages: computed(() =>
      data.damages().map((damage) => toDamageItem(damage, data.photos(damage))),
    ),
    ensureLoaded: () => data.ensureLoaded(),
    refresh: () => data.refresh(),
  };
}

export const damageFeedContribution: PluginCapabilityContribution<DamageFeedProvider> = {
  ref: DAMAGE_FEED_CAPABILITY,
  use: createDamageFeedProvider,
};
