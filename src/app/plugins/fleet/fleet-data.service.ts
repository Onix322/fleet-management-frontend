import { computed, inject, OnDestroy, Service, signal } from '@angular/core';
import { LazyDataStore } from '../../plugin-sdk';
import type {
  ImageProfileDto,
  InspectionPerimeter,
  VanDraftCreatedDto,
  VanDraftDto,
  VanDraftImageDto,
  VanDraftUpdateDto,
  VanDraftUpdatedDto,
  VanGetAllDto,
  VanPageDto,
  VanUpdateDto,
  VehicleMotorizedDto,
} from '../../models/models';
import { HttpClient, HttpEventType, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, Subscribable, Unsubscribable, filter, map, tap, timeout } from 'rxjs';

const IMAGE_LOAD_TIMEOUT_MS = 15_000;

@Service()
export class FleetDataService implements OnDestroy {
  private readonly storeVans = new LazyDataStore<readonly VanGetAllDto[]>(() => this.getVans(), {
    cacheKey: 'fleet.plugin.fleet',
  });

  private readonly storeVanPage = new LazyDataStore<VanPageDto>(
    (id: string) => this.getVanPage(id),
    {
      // One cache entry per vehicle, so navigating between vans never reuses
      // another vehicle's page.
      cacheKey: (id?: string) => (id ? `fleet.vehicle.${id}` : undefined),
    },
  );

  private readonly storeDrafts = new LazyDataStore<readonly VanDraftDto[]>(() => this.getDrafts(), {
    cacheKey: 'fleet.plugin.drafts',
  });

  /**
   * One store per image id, otherwise each load would evict the previous image.
   * Each store holds the object URL of the fetched blob, ready for `<img src>`.
   */
  private readonly imageStores = new Map<string, LazyDataStore<string>>();
  private readonly draftImageUrls = signal<ReadonlyMap<string, string>>(new Map());
  private readonly draftImageSizes = signal<ReadonlyMap<string, number>>(new Map());
  private readonly profileImageSizes = signal<ReadonlyMap<string, number>>(new Map());
  private readonly draftImageRequests = new Map<string, Unsubscribable>();
  private readonly imageObjectUrls = new Map<string, string>();
  private readonly imageIds = signal<readonly string[]>([]);
  private lastVehicleId: string | undefined;

  readonly loadingVans = this.storeVans.initialLoading;
  readonly refreshing = this.storeVans.refreshing;
  readonly version = this.storeVans.version;
  readonly hasData = this.storeVans.hasData;

  readonly loadingVanPage = this.storeVanPage.initialLoading;
  readonly loadingDrafts = this.storeDrafts.initialLoading;
  readonly drafts = computed(() => this.storeDrafts.data() ?? []);
  readonly loadedDraftImages = this.draftImageUrls.asReadonly();
  readonly loadedDraftImageSizes = this.draftImageSizes.asReadonly();

  readonly vehicles = computed(() => this.storeVans.data() ?? []);

  readonly loadedVehicle = computed(() => this.storeVanPage.data());
  /** Object URLs for the current vehicle, aligned with `profileImages` order. */
  readonly loadedProfileImages = computed<readonly (string | null)[]>(() =>
    this.imageIds().map((id) => this.imageStores.get(id)?.data() ?? null),
  );

  readonly mainImageProfile = computed(() => {
    const vehicle = this.loadedVehicle();

    if (!vehicle) return null;
    return vehicle.profileImages.find((img) => img.inspectionPerimeter === 'FRONT_LEFT') ?? null;
  });

  readonly mainImageProfileBlob = computed<string | null>(() => {
    const image = this.mainImageProfile();
    if (!image) return null;
    return this.imageStores.get(image.id)?.data() ?? null;
  });

  readonly mainImageProfileState = computed<'loading' | 'ready' | 'error' | 'empty'>(() => {
    this.imageIds();
    const image = this.mainImageProfile();
    if (!image) return 'empty';
    const store = this.imageStores.get(image.id);
    if (!store) return 'loading';
    if (store.data()) return 'ready';
    if (store.error()) return 'error';
    return 'loading';
  });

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

  ensureLoadedProfileImages(image: ImageProfileDto): void {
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

  ensureLoadedDraftImage(draftId: string, imageId: string): void {
    const key = `${draftId}:${imageId}`;
    if (this.draftImageUrls().has(key) || this.draftImageRequests.has(key)) {
      return;
    }

    const sub = this.getDraftImageBlob(draftId, imageId).subscribe({
      next: (blob) => {
        const url = this.toObjectUrl(key, blob);
        this.draftImageUrls.update((current) => new Map(current).set(key, url));
        this.draftImageSizes.update((current) => new Map(current).set(key, blob.size));
      },
      error: () => {
        // A missing draft image should never break the list.
      },
      complete: () => this.draftImageRequests.delete(key),
    });
    this.draftImageRequests.set(key, sub);
  }

  draftImageUrl(draftId: string, imageId: string): string | null {
    return this.draftImageUrls().get(`${draftId}:${imageId}`) ?? null;
  }

  draftImageSize(draftId: string, imageId: string): number | null {
    return this.draftImageSizes().get(`${draftId}:${imageId}`) ?? null;
  }

  profileImageUrl(imageId: string): string | null {
    return this.imageStores.get(imageId)?.data() ?? null;
  }

  profileImageSize(imageId: string): number | null {
    return this.profileImageSizes().get(imageId) ?? null;
  }

  ngOnDestroy(): void {
    for (const sub of this.draftImageRequests.values()) {
      sub.unsubscribe();
    }
    this.draftImageRequests.clear();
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

  ensureLoadedDrafts(): void {
    this.storeDrafts.ensureLoaded();
  }

  refreshDrafts(): Unsubscribable {
    return this.storeDrafts.refresh();
  }

  /** Draft-based creation: a new empty van draft, filled in by autosave. */
  createDraft(): Observable<VanDraftCreatedDto> {
    return this.http
      .post<VanDraftCreatedDto>('/api/draft/create', {})
      .pipe(tap(() => this.storeDrafts.invalidate()));
  }

  getDraft(id: string): Observable<VanDraftDto> {
    return this.http.get<VanDraftDto>(`/api/draft/${id}`);
  }

  getDrafts(): Observable<VanDraftDto[]> {
    return this.http.get<VanDraftDto[]>('/api/draft/all');
  }

  /** Autosave: PATCH only the fields the user changed. */
  updateDraft(id: string, patch: VanDraftUpdateDto): Observable<VanDraftUpdatedDto> {
    return this.http
      .patch<VanDraftUpdatedDto>(`/api/draft/${id}`, patch)
      .pipe(tap(() => this.storeDrafts.invalidate()));
  }

  /** Uploads a photo and stores it on the backend disk; the response is its DB record. */
  uploadDraftImage(
    draftId: string,
    file: File,
    inspectionPerimeter: InspectionPerimeter,
    onProgress?: (percent: number) => void,
  ): Observable<VanDraftImageDto> {
    const body = new FormData();
    body.append('file', file, file.name);
    body.append('inspectionPerimeter', inspectionPerimeter);
    const req = new HttpRequest('POST', `/api/draft/${draftId}/images`, body, {
      reportProgress: true,
    });
    return this.http.request<VanDraftImageDto>(req).pipe(
      tap((event) => {
        if (event.type === HttpEventType.UploadProgress) {
          const total = event.total ?? 0;
          onProgress?.(total ? Math.round((event.loaded / total) * 100) : 0);
        }
      }),
      filter(
        (event): event is HttpResponse<VanDraftImageDto> => event.type === HttpEventType.Response,
      ),
      map((event) => event.body as VanDraftImageDto),
      tap(() => this.storeDrafts.invalidate()),
    );
  }

  deleteDraftImage(draftId: string, imageId: string): Observable<void> {
    return this.http
      .delete<void>(`/api/draft/${draftId}/images/${imageId}`)
      .pipe(tap(() => this.storeDrafts.invalidate()));
  }

  deleteDraft(id: string): Observable<void> {
    return this.http.delete<void>(`/api/draft/${id}`).pipe(
      tap(() => {
        const current = this.storeDrafts.data();
        if (current) {
          this.storeDrafts.set(current.filter((draft) => draft.id !== id));
        } else {
          this.storeDrafts.invalidate();
        }
      }),
    );
  }

  /** Promotes a completed draft to a real van. */
  createFromDraft(draftId: string): Observable<VehicleMotorizedDto> {
    return this.http.post<VehicleMotorizedDto>(`/api/vehicle/van/from-draft/${draftId}`, null).pipe(
      tap((vehicle) => {
        this.storeDrafts.invalidate();
        this.syncVanInCache(vehicle);
      }),
    );
  }

  /** Autosaved edit of an existing van. */
  updateVan(id: string, patch: VanUpdateDto): Observable<VehicleMotorizedDto> {
    return this.http.put<VehicleMotorizedDto>(`/api/vehicle/van/${id}`, patch).pipe(
      tap((vehicle) => {
        this.storeVanPage.invalidate(id);
        this.syncVanInCache(vehicle);
      }),
    );
  }

  deleteVan(id: string): Observable<unknown> {
    return this.http.delete(`/api/vehicle/van/${id}`).pipe(
      tap(() => {
        this.storeVanPage.invalidate(id);
        this.removeVanFromCache(id);
      }),
    );
  }

  getVanPage(id: string): Observable<VanPageDto> {
    return this.http.get<VanPageDto>(`/api/vehicle/van/${id}`);
  }

  getVanPageByVin(vin: string): Observable<VanPageDto> {
    return this.http.get<VanPageDto>(`/api/vehicle/van/vin/${encodeURIComponent(vin)}`);
  }

  private getVans(): Subscribable<VanGetAllDto[]> {
    return this.http.get<VanGetAllDto[]>('/api/vehicle/van/all');
  }

  private syncVanInCache(vehicle: VehicleMotorizedDto): void {
    const current = this.storeVans.data();
    if (!current) {
      this.storeVans.invalidate();
      return;
    }

    const item: VanGetAllDto = {
      id: vehicle.id,
      licensePlate: vehicle.licensePlate,
      vin: vehicle.vin,
      ownershipType: vehicle.ownType,
      totalMileage: vehicle.totalMileage,
      operationalStatus: vehicle.operationalStatus,
    };

    const exists = current.some((entry) => entry.id === vehicle.id);
    this.storeVans.set(
      exists
        ? current.map((entry) => (entry.id === vehicle.id ? item : entry))
        : [...current, item],
    );
  }

  private removeVanFromCache(id: string): void {
    const current = this.storeVans.data();
    if (current) {
      this.storeVans.set(current.filter((entry) => entry.id !== id));
    } else {
      this.storeVans.invalidate();
    }
  }

  private getDraftImageBlob(draftId: string, imageId: string): Observable<Blob> {
    return this.http
      .get(`/api/draft/${draftId}/images/${imageId}/raw`, {
        responseType: 'blob',
      })
      .pipe(timeout(IMAGE_LOAD_TIMEOUT_MS));
  }

  private getImageUrl(id: string): Subscribable<string> {
    return this.http
      .get(`/api/image/profile/raw/${id}`, { responseType: 'blob' })
      .pipe(
        timeout(IMAGE_LOAD_TIMEOUT_MS),
        tap((blob) =>
          this.profileImageSizes.update((current) => new Map(current).set(id, blob.size)),
        ),
        map((blob) => this.toObjectUrl(id, blob)),
      );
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
