import { computed, Service } from '@angular/core';
import { LazyDataStore } from '../../plugin-sdk';
import { Alert } from '../../models/fleet.models';
import { ALERTS } from './alerts.data';
import {BehaviorSubject, from, of, Subscribable, Unsubscribable} from 'rxjs';

const LOAD_DELAY_MS = 700;

@Service()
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

  refresh(): Unsubscribable {
    return this.store.refresh();
  }

  private  fetchAlerts(): Subscribable<readonly Alert[]> {
    return of(ALERTS);
  }
}
