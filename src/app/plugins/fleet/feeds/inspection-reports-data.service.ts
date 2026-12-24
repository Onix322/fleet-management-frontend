import {computed, effect, inject, OnDestroy, Service, signal} from '@angular/core';
import {LazyDataStore} from '../../../plugin-sdk';
import type {ReportInspection, ReportUpdateDto} from '../../../models/models';
import {HttpClient} from '@angular/common/http';
import {map, Observable, of, Subscribable, tap, Unsubscribable} from 'rxjs';
import {ProcessedInspectionReport} from '../../../models/inspection-feed';


@Service()
export class InspectionReportsDataService implements OnDestroy {

  private readonly store = new LazyDataStore<readonly ReportInspection[]>(
    () => this.fetchReports(),
    {
      cacheKey: 'fleet.plugin.reports',
    },
  );

  readonly reports = computed(() => this.store.data() ?? [])

  /** True only until the first successful fetch; revisits use the cache. */
  readonly loading = this.store.initialLoading;
  readonly refreshing = this.store.refreshing;
  readonly version = this.store.version;
  readonly hasData = this.store.hasData;

  /** Object URLs of the raw report photos, keyed by image id. */
  private readonly imageUrls = signal<ReadonlyMap<string, string>>(new Map());
  private readonly imageSizes = signal<ReadonlyMap<string, number>>(new Map());
  private readonly requestedImages = new Set<string>();
  private readonly imageObjectUrls = new Map<string, string>();

  /**
   * Reports together with their renderable photo URLs. Reading the image-url
   * signal keeps consumers reactive: rows/carousels update as photos arrive.
   */
  readonly processedReports = computed<readonly ProcessedInspectionReport[]>(() => {
    const urls = this.imageUrls();
    return this.reports().map((report) => ({
      report,
      urls: (report.images ?? [])
        .map((image) => urls.get(image.id))
        .filter((url): url is string => Boolean(url)),
    }));
  });

  readonly inProgress = computed(
    () => this.reports().filter((report) => report.status === 'InProgress').length,
  );

  private http: HttpClient = inject(HttpClient);

  constructor() {
    // Fetch every report photo as soon as the reports arrive, so both the
    // collapsed thumbnails and the expanded gallery have something to render.
    effect(() => {
      for (const report of this.reports()) {
        for (const image of report.images ?? []) {
          this.ensureImageLoaded(image.id);
        }
      }
    });
  }

  ngOnDestroy(): void {
    for (const url of this.imageObjectUrls.values()) {
      URL.revokeObjectURL(url);
    }
    this.imageObjectUrls.clear();
  }

  /** Lazy: called by a page or widget that needs reports. */
  ensureLoaded(): void {
    this.store.ensureLoaded();
  }

  invalidate(): void {
    this.store.invalidate();
  }

  refresh(): Unsubscribable {
    return this.store.refresh();
  }

  getReport(id: string): Observable<ReportInspection> {
    const existing = this.reports().find((item) => item.id === id);
    if (existing) {
      this.loadReportImages(existing);
      return of(existing);
    }
    return this.http
      .get<ReportInspection>(`/api/report/${id}`)
      .pipe(tap((report) => this.loadReportImages(report)));
  }

  photoUrl(imageId: string): string | null {
    return this.imageUrls().get(imageId) ?? null;
  }

  photoSize(imageId: string): number | null {
    return this.imageSizes().get(imageId) ?? null;
  }

  updateReport(id: string, patch: ReportUpdateDto): Observable<ReportInspection> {
    return this.http.put<ReportInspection>(`/api/report/${id}`, patch).pipe(
      tap((updated) => {
        const existing = this.reports().find((item) => item.id === id);
        const next: ReportInspection = existing
          ? {
              ...existing,
              ...updated,
              images: updated.images ?? existing.images,
              vehicle: updated.vehicle ?? existing.vehicle,
            }
          : updated;
        if (this.hasData()) {
          this.store.set(this.reports().map((item) => (item.id === id ? next : item)));
        }
      }),
    );
  }

  deleteReport(id: string): Observable<void> {
    return this.http.delete<void>(`/api/report/${id}`).pipe(
      tap(() => {
        const report = this.reports().find((item) => item.id === id);
        const removedImages = new Set((report?.images ?? []).map((image) => image.id));
        if (removedImages.size > 0) {
          const urls = new Map(this.imageUrls());
          for (const imageId of removedImages) {
            const url = this.imageObjectUrls.get(imageId);
            if (url) {
              URL.revokeObjectURL(url);
            }
            this.imageObjectUrls.delete(imageId);
            this.requestedImages.delete(imageId);
            urls.delete(imageId);
          }
          this.imageUrls.set(urls);
        }
        if (this.hasData()) {
          this.store.set(this.reports().filter((item) => item.id !== id));
        }
      }),
    );
  }

  private fetchReports(): Subscribable<readonly ReportInspection[]> {
    return this.http.get<ReportInspection[]>('/api/report/all')
  }

  private loadReportImages(report: ReportInspection): void {
    for (const image of report.images ?? []) {
      this.ensureImageLoaded(image.id);
    }
  }

  private ensureImageLoaded(id: string): void {
    if (!id || this.requestedImages.has(id)) {
      return;
    }

    this.requestedImages.add(id);
    this.getImageUrl(id).subscribe({
      next: ({ url, size }) => {
        const previous = this.imageObjectUrls.get(id);
        if (previous) {
          URL.revokeObjectURL(previous);
        }
        this.imageObjectUrls.set(id, url);
        this.imageUrls.update((urls) => new Map(urls).set(id, url));
        this.imageSizes.update((sizes) => new Map(sizes).set(id, size));
      },
      error: () => {
        // Let a later render retry a photo that failed to load once.
        this.requestedImages.delete(id);
      },
    });
  }

  private getImageUrl(id: string): Subscribable<{ url: string; size: number }> {
    return this.http
      .get(`/api/image/report/raw/${id}`, { responseType: 'blob' })
      .pipe(map((blob) => ({ url: URL.createObjectURL(blob), size: blob.size })));
  }
}
