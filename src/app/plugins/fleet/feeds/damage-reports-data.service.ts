import { computed, effect, inject, OnDestroy, Service, signal } from '@angular/core';
import { LazyDataStore } from '../../../plugin-sdk';
import type { ReportDamage } from '../../../models/models';
import { Subscribable, Unsubscribable, map } from 'rxjs';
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

  private fetchDamages(): Subscribable<readonly ReportDamage[]> {
    return this.http.get<ReportDamage[]>('/api/report/damage/all');
  }

  private ensureImageLoaded(id: string): void {
    if (!id || this.requestedImages.has(id)) {
      return;
    }

    this.requestedImages.add(id);
    this.getImageUrl(id).subscribe({
      next: (url) => {
        const previous = this.imageObjectUrls.get(id);
        if (previous) {
          URL.revokeObjectURL(previous);
        }
        this.imageObjectUrls.set(id, url);
        this.imageUrls.update((urls) => new Map(urls).set(id, url));
      },
      error: () => {
        // Let a later render retry a photo that failed to load once.
        this.requestedImages.delete(id);
      },
    });
  }

  private getImageUrl(id: string): Subscribable<string> {
    return this.http
      .get(`/api/image/report/raw/${id}`, { responseType: 'blob' })
      .pipe(map((blob) => URL.createObjectURL(blob)));
  }
}
