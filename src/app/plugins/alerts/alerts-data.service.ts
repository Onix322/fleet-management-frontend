import { Injectable, computed } from '@angular/core';
import { Alert, LazyDataStore } from '../../plugin-sdk';
import { ALERTS } from './alerts.data';

const LOAD_DELAY_MS = 700;

@Injectable({ providedIn: 'root' })
export class AlertsDataService {
  private readonly store = new LazyDataStore<readonly Alert[]>(() => this.fetchAlerts(), {
    cacheKey: 'fleet.plugin.alerts',
  });

  readonly loading = this.store.initialLoading;
  readonly refreshing = this.store.refreshing;
  readonly version = this.store.version;
  readonly hasData = this.store.hasData;

  readonly alerts = computed(() => this.store.data() ?? []);
  readonly expiringTuv = computed(
    () => this.alerts().filter((alert) => alert.type === 'ExpiringTUV').length,
  );
  readonly newDamages = computed(
    () => this.alerts().filter((alert) => alert.type === 'NewDamage').length,
  );

  ensureLoaded(): void {
    this.store.ensureLoaded();
  }

  refresh(): Promise<void> {
    return this.store.refresh();
  }

  private async fetchAlerts(): Promise<readonly Alert[]> {
    await new Promise<void>((resolve) => setTimeout(resolve, LOAD_DELAY_MS));
    return ALERTS;
  }
}
