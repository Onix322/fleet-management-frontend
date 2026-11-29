import {computed, inject, Service} from '@angular/core';
import {LazyDataStore} from '../../plugin-sdk';
import {VanSummary, VanPageDto} from '../../models/fleet.models';
import {HttpClient} from '@angular/common/http';
import {Subscribable, Unsubscribable} from 'rxjs';

@Service()
export class FleetDataService {
  private readonly storeVans = new LazyDataStore<readonly VanSummary[]>(() => this.getVans(), {
    cacheKey: 'fleet.plugin.fleet',
  });

  private readonly storeVanPage = new LazyDataStore<VanPageDto>((id: string) => this.getVanPage(id), {
    // One cache entry per vehicle, so navigating between vans never reuses
    // another vehicle's page.
    cacheKey: (id?: string) => (id ? `fleet.vehicle.${id}` : undefined),
  });

  readonly loadingVans = this.storeVans.initialLoading;
  readonly refreshing = this.storeVans.refreshing;
  readonly version = this.storeVans.version;
  readonly hasData = this.storeVans.hasData;

  readonly loadingVanPage = this.storeVanPage.initialLoading;

  readonly vehicles = computed(() => this.storeVans.data() ?? []);
  readonly loadedVehicle = computed(() => this.storeVanPage.data())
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
    this.storeVanPage.ensureLoaded(id);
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

}
