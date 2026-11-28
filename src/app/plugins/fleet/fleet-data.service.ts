import { Injectable, computed } from '@angular/core';
import { LazyDataStore, Vehicle } from '../../plugin-sdk';
import { VEHICLES } from './fleet.data';

const LOAD_DELAY_MS = 700;

@Injectable({ providedIn: 'root' })
export class FleetDataService {
  private readonly store = new LazyDataStore<readonly Vehicle[]>(() => this.fetchVehicles(), {
    cacheKey: 'fleet.plugin.fleet',
  });

  readonly loading = this.store.initialLoading;
  readonly refreshing = this.store.refreshing;
  readonly version = this.store.version;
  readonly hasData = this.store.hasData;

  readonly vehicles = computed(() => this.store.data() ?? []);
  readonly active = computed(
    () => this.vehicles().filter((vehicle) => vehicle.status === 'Active').length,
  );
  readonly workshop = computed(
    () => this.vehicles().filter((vehicle) => vehicle.status === 'Workshop').length,
  );

  ensureLoaded(): void {
    this.store.ensureLoaded();
  }

  refresh(): Promise<void> {
    return this.store.refresh();
  }

  private async fetchVehicles(): Promise<readonly Vehicle[]> {
    await new Promise<void>((resolve) => setTimeout(resolve, LOAD_DELAY_MS));
    return VEHICLES;
  }
}
