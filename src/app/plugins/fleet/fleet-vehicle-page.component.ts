import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AnimateOnChangeDirective,
  CapsuleComponent,
  MediaCarouselComponent,
  NavPillComponent,
  PageHeaderComponent,
  Report,
  ReportRowComponent,
  SectionHeaderComponent,
  SkeletonComponent,
  SkeletonRowComponent,
  Vehicle,
} from '../../plugin-sdk';
import { VEHICLE_REPORTS } from './fleet.data';
import { FleetDataService } from './fleet-data.service';

@Component({
  selector: 'app-fleet-vehicle-page',
  imports: [
    DecimalPipe,
    RouterLink,
    CapsuleComponent,
    MediaCarouselComponent,
    NavPillComponent,
    PageHeaderComponent,
    ReportRowComponent,
    SectionHeaderComponent,
    SkeletonComponent,
    SkeletonRowComponent,
    AnimateOnChangeDirective,
  ],
  templateUrl: './fleet-vehicle-page.component.html',
  styleUrl: './fleet-vehicle-page.component.css',
})
export class FleetVehiclePageComponent {
  readonly vehicleId = input.required<string>();

  private readonly data = inject(FleetDataService);

  readonly loading = this.data.loading;
  readonly dataVersion = this.data.version;
  readonly vehicle = computed<Vehicle | undefined>(() =>
    this.data.vehicles().find((vehicle) => vehicle.id === this.vehicleId()),
  );
  readonly reports = computed(() => {
    const vehicle = this.vehicle();
    return VEHICLE_REPORTS.map((report) => ({
      ...report,
      vehicleId: vehicle?.id ?? report.vehicleId,
      licensePlate: vehicle?.licensePlate ?? report.licensePlate,
      vin: vehicle?.vin ?? report.vin,
    }));
  });
  readonly expandedReportId = signal<string | null>(VEHICLE_REPORTS[0]?.id ?? null);
  readonly photos = computed(() => this.vehicle()?.photos ?? []);
  readonly damagePhotos = computed(() => this.vehicle()?.damagePhotos ?? []);
  readonly skeletonTiles = [1, 2, 3, 4, 5];
  readonly skeletonRows = [1, 2];

  constructor() {
    this.data.ensureLoaded();
  }

  toggle(report: Report): void {
    this.expandedReportId.update((id) => (id === report.id ? null : report.id));
  }
}
