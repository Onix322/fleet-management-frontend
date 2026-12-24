import { computed, effect, inject, OnDestroy, Service, signal } from '@angular/core';
import { LazyDataStore } from '../../../plugin-sdk';
import type { ReportDamage, ReportUpdateDto } from '../../../models/models';
import { Observable, Subscribable, Unsubscribable, map, of, switchMap, tap, throwError } from 'rxjs';
import { HttpClient } from '@angular/common/http';

/** Fleet-wide damage feed, owned by the Fleet plugin. */
@Service()
export class DamageReportsDataService implements OnDestroy {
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
  readonly totalDamages = computed(() => this.damages().length);
  readonly newCount = computed(
    () => this.damages().filter((damage) => damage.status === 'NEW').length,
  );
  readonly repaired = computed(
    () => this.damages().filter((damage) => damage.status === 'REPAIRED').length,
  );

  /** Object URLs of the raw report photos, keyed by image id. */
  private readonly imageUrls = signal<ReadonlyMap<string, string>>(new Map());
  private readonly imageSizes = signal<ReadonlyMap<string, number>>(new Map());
  private readonly requestedImages = new Set<string>();
  private readonly imageObjectUrls = new Map<string, string>();

  private http: HttpClient = inject(HttpClient);

  constructor() {
    // Load each damage photo as soon as the reports arrive, so the collapsed
    // row thumbnail and the expanded gallery share the same object URL.
    effect(() => {
      for (const damage of this.damages()) {
        for (const image of damage.images ?? []) {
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

  /** Lazy: called by a page or widget that needs damages. */
  ensureLoaded(): void {
    this.store.ensureLoaded();
  }

  invalidate(): void {
    this.store.invalidate();
  }

  /**
   * Renderable URLs for a damage's photos, in API order.
   *
   * The resolved blob URL wins; until it arrives the API path is used as a
   * fallback, so a backend that already returns a usable URL keeps working.
   */
  photos(damage: ReportDamage): readonly string[] {
    const urls = this.imageUrls();
    return (damage.images ?? [])
      .map((image) => urls.get(image.id) ?? image.path)
      .filter((url): url is string => Boolean(url));
  }

  refresh(): Unsubscribable {
    return this.store.refresh();
  }

  getReport(id: string): Observable<ReportDamage> {
    const existing = this.damages().find((item) => item.id === id);
    if (existing) {
      this.loadReportImages(existing);
      return of(existing);
    }
    return this.http.get<ReportDamage[]>('/api/report/damage/all').pipe(
      tap((items) => this.store.set(items)),
      map((items) => items.find((item) => item.id === id)),
      switchMap((report) =>
        report ? of(report) : throwError(() => new Error('Report not found.')),
      ),
      tap((report) => this.loadReportImages(report)),
    );
  }

  photoUrl(imageId: string): string | null {
    return this.imageUrls().get(imageId) ?? null;
  }

  photoSize(imageId: string): number | null {
    return this.imageSizes().get(imageId) ?? null;
  }

  updateDamage(id: string, patch: ReportUpdateDto): Observable<ReportDamage> {
    return this.http.put<ReportDamage>(`/api/report/damage/${id}`, patch).pipe(
      tap((updated) => {
        const existing = this.damages().find((item) => item.id === id);
        const next: ReportDamage = existing
          ? {
              ...existing,
              ...updated,
              images: updated.images ?? existing.images,
              vehicle: updated.vehicle ?? existing.vehicle,
            }
          : updated;
        if (this.hasData()) {
          this.store.set(this.damages().map((item) => (item.id === id ? next : item)));
        }
      }),
    );
  }

  deleteDamage(id: string): Observable<void> {
    return this.http.delete<void>(`/api/report/damage/${id}`).pipe(
      tap(() => {
        const damage = this.damages().find((item) => item.id === id);
        const removedImages = new Set((damage?.images ?? []).map((image) => image.id));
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
          this.store.set(this.damages().filter((item) => item.id !== id));
        }
      }),
    );
  }

  private fetchDamages(): Subscribable<readonly ReportDamage[]> {
    return this.http.get<ReportDamage[]>('/api/report/damage/all');
  }

  private loadReportImages(report: ReportDamage): void {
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
