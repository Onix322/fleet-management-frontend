import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  AnimateOnChangeDirective,
  FleetRowComponent,
  SectionHeaderComponent,
  SkeletonRowComponent,
  Vehicle,
} from '../../../plugin-sdk';
import { FleetDataService } from '../fleet-data.service';

/** Dashboard section owned by the Fleet plugin. */
@Component({
  selector: 'app-fleet-dashboard-section',
  imports: [
    SectionHeaderComponent,
    FleetRowComponent,
    SkeletonRowComponent,
    AnimateOnChangeDirective,
  ],
  templateUrl: './fleet-dashboard-section.component.html',
  styleUrl: './fleet-dashboard-section.component.css',
})
export class FleetDashboardSectionComponent {
  private readonly data = inject(FleetDataService);
  private readonly router = inject(Router);

  readonly loading = this.data.loading;
  readonly dataVersion = this.data.version;
  readonly vehicles = this.data.vehicles;
  readonly skeletonRows = [1, 2, 3];

  constructor() {
    this.data.ensureLoaded();
  }

  openVehicle(vehicle: Vehicle): void {
    void this.router.navigate(['/plugins', 'fleet', 'vehicle', vehicle.id]);
  }
}
