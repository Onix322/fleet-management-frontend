import {computed, inject, Service} from '@angular/core';
import { LazyDataStore } from '../../plugin-sdk';
import { Report } from '../../models/fleet.models';
import { REPORTS } from './reports.data';
import {HttpClient} from '@angular/common/http';
import {Subject, Subscribable, Subscriber, Subscription, Unsubscribable} from 'rxjs';

const LOAD_DELAY_MS = 700;

@Service()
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

  private http: HttpClient = inject(HttpClient);

  /** Lazy: called when a page or widget that needs reports is entered. */
  ensureLoaded(): void {
    this.store.ensureLoaded();
  }

  refresh(): Unsubscribable {
    return this.store.refresh();
  }

  private fetchReports(): Subscribable<Report[]> {
    // Replace this with the real HTTP call; the component API stays identical.
    //await new Promise<void>((resolve) => setTimeout(resolve, LOAD_DELAY_MS));
    //return REPORTS;
    return new Subject<Report[]>();
  }
}
