import { computed, Service } from '@angular/core';
import { LazyDataStore } from '../../../plugin-sdk';
import type { DamageReport } from '../../../models/damage.models';
import { DAMAGE_REPORTS } from './damage-reports.data';
import { of, Subscribable, Unsubscribable } from 'rxjs';

/** Fleet-wide damage feed, owned by the Reports plugin. */
@Service()
export class DamageReportsDataService {
  private readonly store = new LazyDataStore<readonly DamageReport[]>(() => this.fetchDamages(), {
    cacheKey: 'fleet.plugin.damage-reports',
  });

  /** True only until the first successful fetch; revisits use the cache. */
  readonly loading = this.store.initialLoading;
  readonly refreshing = this.store.refreshing;
  readonly version = this.store.version;
  readonly hasData = this.store.hasData;

  readonly damages = computed(() => this.store.data() ?? []);
  readonly total = computed(() => this.damages().length);
  readonly newCount = computed(
    () => this.damages().filter((damage) => damage.status === 'NEW').length,
  );
  readonly repaired = computed(
    () => this.damages().filter((damage) => damage.status === 'REPAIRED').length,
  );

  /** Lazy: called when the damages page is entered. */
  ensureLoaded(): void {
    this.store.ensureLoaded();
  }

  refresh(): Unsubscribable {
    return this.store.refresh();
  }

  private fetchDamages(): Subscribable<readonly DamageReport[]> {
    // Replace with the real HTTP call; the component API stays identical.
    return of(DAMAGE_REPORTS);
  }
}
