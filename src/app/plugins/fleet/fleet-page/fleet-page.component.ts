import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  AnimateOnChangeDirective,
  PageHeaderComponent,
  SectionHeaderComponent,
  SkeletonComponent,
  SkeletonRowComponent,
  StatItemComponent,
} from '../../../plugin-sdk';
import {VanPageDto, VanSummary} from '../../../models/fleet.models';
import { VehicleRowComponent } from '../components/vehicle-row/vehicle-row.component';
import { FleetDataService } from './fleet-data.service';

@Component({
  selector: 'app-fleet-page',
  imports: [
    PageHeaderComponent,
    SectionHeaderComponent,
    StatItemComponent,
    VehicleRowComponent,
    SkeletonComponent,
    SkeletonRowComponent,
    AnimateOnChangeDirective,
  ],
  templateUrl: './fleet-page.component.html',
  styleUrl: './fleet-page.component.css',
})
export class FleetPageComponent {
  private readonly data = inject(FleetDataService);
  private readonly router = inject(Router);

  readonly loading = this.data.loadingVans;
  readonly dataVersion = this.data.version;
  readonly vehicles = this.data.vehicles;
  readonly active = this.data.active;
  readonly workshop = this.data.workshop;
  readonly statSkeletons = [1, 2, 3];
  readonly skeletonRows = [1, 2, 3];

  constructor() {
    this.data.ensureLoadedSummaryVans();
  }

  openVehicle(vehicle: VanSummary): void {
    void this.router.navigate(['/plugins', 'fleet', 'vehicle', vehicle.id]);
  }
}
