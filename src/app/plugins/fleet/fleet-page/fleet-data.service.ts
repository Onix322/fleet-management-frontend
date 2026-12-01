import {computed, inject, OnDestroy, Service, signal} from '@angular/core';
import {LazyDataStore} from '../../../plugin-sdk';
import {VanSummary, VanPageDto, ImageProfile} from '../../../models/fleet.models';
import type {DamageReport} from '../../../models/damage.models';
import {mockDamages} from '../damages.data';
import {HttpClient} from '@angular/common/http';
import {Subscribable, Unsubscribable, map} from 'rxjs';

@Service()
export class FleetDataService implements OnDestroy {
  private readonly storeVans = new LazyDataStore<readonly VanSummary[]>(() => this.getVans(), {
    cacheKey: 'fleet.plugin.fleet',
  });

  private readonly storeVanPage = new LazyDataStore<VanPageDto>((id: string) => this.getVanPage(id), {
    // One cache entry per vehicle, so navigating between vans never reuses
    // another vehicle's page.
    cacheKey: (id?: string) => (id ? `fleet.vehicle.${id}` : undefined),
  });


  /**
   * One store per image id, otherwise each load would evict the previous image.
   * Each store holds the object URL of the fetched blob, ready for `<img src>`.
   */
  private readonly imageStores = new Map<string, LazyDataStore<string>>();
  private readonly imageObjectUrls = new Map<string, string>();
  private readonly imageIds = signal<readonly string[]>([]);
  private readonly imagePlaceholder: string = "assets/img/camera.png";
  private lastVehicleId: string | undefined;

  readonly loadingVans = this.storeVans.initialLoading;
  readonly refreshing = this.storeVans.refreshing;
  readonly version = this.storeVans.version;
  readonly hasData = this.storeVans.hasData;

  readonly loadingVanPage = this.storeVanPage.initialLoading;

  readonly vehicles = computed(() => this.storeVans.data() ?? []);

  readonly loadedVehicle = computed(() => this.storeVanPage.data())
  /** Object URLs for the current vehicle, aligned with `profileImages` order. */
  readonly loadedProfileImages = computed<readonly (string | null)[]>(() =>
    this.imageIds().map((id) => this.imageStores.get(id)?.data() ?? null),
  )

  readonly mainImageProfile = computed(() => {
    const vehicle = this.loadedVehicle();
    if(!vehicle) return this.imagePlaceholder;
    const image = vehicle.profileImages.find(img => img.inspectionPerimeter == "FRONT_LEFT")
    if (!image) return this.imagePlaceholder
    return this.imageStores.get(image.id)?.data() ?? this.imagePlaceholder
  })

  readonly damages = computed<readonly DamageReport[]>(() => {
    const vehicle = this.loadedVehicle();
    return vehicle
      ? mockDamages(vehicle.id, vehicle.licensePlate, vehicle.vin)
      : [];
  })

  readonly active = computed(
    () => this.vehicles().filter((vehicle) => vehicle.operationalStatus === 'ACTIVE').length,
  );
  readonly workshop = computed(
    () => this.vehicles().filter((vehicle) => vehicle.operationalStatus === 'WORKSHOP').length,
  );

  private http: HttpClient = inject(HttpClient);

  ensureLoadedSummaryVans(): void {
    this.storeVans.ensureLoaded();
  }

  ensureLoadedVanPage(id: string): void {
    // Switching vehicle: forget the previous vehicle's image list so its
    // photos never leak into the new page.
    if (this.lastVehicleId !== id) {
      this.lastVehicleId = id;
      this.imageIds.set([]);
    }
    this.storeVanPage.ensureLoaded(id);
  }

  ensureLoadedProfileImages(image: ImageProfile): void {
    if (!image?.id) {
      return;
    }

    let store = this.imageStores.get(image.id);
    if (!store) {
      const id = image.id;
      // Object URLs cannot be cached across reloads, so no `cacheKey`.
      store = new LazyDataStore<string>(() => this.getImageUrl(id));
      this.imageStores.set(id, store);
      this.imageIds.update((ids) => (ids.includes(id) ? ids : [...ids, id]));
    }

    store.ensureLoaded();
  }

  ngOnDestroy(): void {
    for (const url of this.imageObjectUrls.values()) {
      URL.revokeObjectURL(url);
    }
    this.imageObjectUrls.clear();
  }

  refreshSummaryVans(): Unsubscribable {
    return this.storeVans.refresh();
  }

  refreshVanPage(): Unsubscribable {
    return this.storeVanPage.refresh();
  }

  private getVans(): Subscribable<VanSummary[]> {
    //await new Promise<void>((resolve) => setTimeout(resolve, LOAD_DELAY_MS));
    //return VEHICLES;
    return this.http.get<VanSummary[]>("/api/vehicle/van/all")
  }

  private getVanPage(id: string): Subscribable<VanPageDto> {
    return this.http.get<VanPageDto>(`/api/vehicle/van/${id}`)
  }

  private getImageUrl(id: string): Subscribable<string> {
    return this.http
      .get(`/api/image/profile/raw/${id}`, {responseType: 'blob'})
      .pipe(map((blob) => this.toObjectUrl(id, blob)));
  }

  private toObjectUrl(id: string, blob: Blob): string {
    const previous = this.imageObjectUrls.get(id);
    if (previous) {
      URL.revokeObjectURL(previous);
    }

    const url = URL.createObjectURL(blob);
    this.imageObjectUrls.set(id, url);
    return url;
  }
}
