import { Injectable, computed } from '@angular/core';
import { LazyDataStore, Report } from '../../plugin-sdk';
import { REPORTS } from './reports.data';

const LOAD_DELAY_MS = 700;

@Injectable({ providedIn: 'root' })
export class ReportsDataService {
  private readonly store = new LazyDataStore<readonly Report[]>(() => this.fetchReports(), {
    cacheKey: 'fleet.plugin.reports',
  });

  /** True only until the first successful fetch; revisits use the cache. */
  readonly loading = this.store.initialLoading;
  readonly refreshing = this.store.refreshing;
  readonly version = this.store.version;
  readonly hasData = this.store.hasData;

  readonly reports = computed(() => this.store.data() ?? []);
  readonly totalDamages = computed(() =>
    this.reports().reduce((total, report) => total + report.damageCount, 0),
  );
  readonly inProgress = computed(
    () => this.reports().filter((report) => report.status === 'InProgress').length,
  );

  /** Lazy: called when a page or widget that needs reports is entered. */
  ensureLoaded(): void {
    this.store.ensureLoaded();
  }

  refresh(): Promise<void> {
    return this.store.refresh();
  }

  private async fetchReports(): Promise<readonly Report[]> {
    // Replace this with the real HTTP call; the component API stays identical.
    await new Promise<void>((resolve) => setTimeout(resolve, LOAD_DELAY_MS));
    return REPORTS;
  }
}
