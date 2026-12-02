import { computed, inject, Service } from '@angular/core';
import { LazyDataStore } from '../../../plugin-sdk';
import type { ReportInspection } from '../../../models/models';
import { HttpClient } from '@angular/common/http';
import { Subscribable, Unsubscribable } from 'rxjs';

@Service()
export class ReportsDataService {
  private readonly store = new LazyDataStore<readonly ReportInspection[]>(
    () => this.fetchReports(),
    {
      cacheKey: 'fleet.plugin.reports',
    },
  );

  /** True only until the first successful fetch; revisits use the cache. */
  readonly loading = this.store.initialLoading;
  readonly refreshing = this.store.refreshing;
  readonly version = this.store.version;
  readonly hasData = this.store.hasData;

  readonly reports = computed(() => this.store.data() ?? []);
  readonly totalDamages = computed(() =>
    this.reports().reduce(
      (total, report) => total + (report.vehicle?.reportDamages.length ?? 0),
      0,
    ),
  );
  readonly inProgress = computed(
    () => this.reports().filter((report) => report.status === 'InProgress').length,
  );

  private http: HttpClient = inject(HttpClient);

  /** Lazy: called when a page or widget that needs reports is entered. */
  ensureLoaded(): void {
    this.store.ensureLoaded();
  }

  refresh(): Unsubscribable {
    return this.store.refresh();
  }

  private fetchReports(): Subscribable<readonly ReportInspection[]> {
    return this.http.get<ReportInspection[]>('/api/report/all');
  }
}
