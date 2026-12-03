import { computed, inject, Service } from '@angular/core';
import { LazyDataStore } from '../../plugin-sdk';
import type { ReportDamage } from '../../models/models';
import { Subscribable, Unsubscribable } from 'rxjs';
import { HttpClient } from '@angular/common/http';

/** Fleet-wide damage feed, owned by the Damages plugin. */
@Service()
export class DamageReportsDataService {
  private readonly store = new LazyDataStore<readonly ReportDamage[]>(
    () => this.fetchDamages(),
    {
      cacheKey: 'fleet.plugin.damage-reports',
    },
  );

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

  private http: HttpClient = inject(HttpClient);

  /** Lazy: called when the damages page is entered. */
  ensureLoaded(): void {
    this.store.ensureLoaded();
  }

  refresh(): Unsubscribable {
    return this.store.refresh();
  }

  private fetchDamages(): Subscribable<readonly ReportDamage[]> {
    return this.http.get<ReportDamage[]>('/api/report/damage/all');
  }
}
