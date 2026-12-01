import { computed, inject } from '@angular/core';
import type {
  DamageFeedProvider,
  DamageItem,
  PluginCapabilityContribution,
} from '../../plugin-sdk';
import { DAMAGE_FEED_CAPABILITY } from '../../plugin-sdk';
import type { DamageReport } from '../../models/damage.models';
import { DamageReportsDataService } from './damage-reports-data.service';

/** Projects the owner's model into the SDK contract exchanged with consumers. */
export function toDamageItem(damage: DamageReport): DamageItem {
  return {
    id: damage.id,
    vehicleId: damage.vehicleId,
    plate: damage.licensePlate,
    vin: damage.vin,
    occurredAt: damage.occurredAt,
    reportedAt: damage.reportedAt,
    reportedBy: damage.reportedBy,
    mileage: damage.mileage,
    side: damage.side,
    description: damage.description,
    status: damage.status,
    photos: damage.imageUrls,
  };
}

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
    damages: computed(() => data.damages().map(toDamageItem)),
    ensureLoaded: () => data.ensureLoaded(),
    refresh: () => data.refresh(),
  };
}

export const damageFeedContribution: PluginCapabilityContribution<DamageFeedProvider> = {
  ref: DAMAGE_FEED_CAPABILITY,
  use: createDamageFeedProvider,
};
