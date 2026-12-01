import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  AnimateOnChangeDirective,
  SectionHeaderComponent,
  SkeletonRowComponent,
} from '../../../plugin-sdk';
import {VanPageDto, VanSummary} from '../../../models/fleet.models';
import { VehicleRowComponent } from './vehicle-row/vehicle-row.component';
import { FleetDataService } from '../fleet-page/fleet-data.service';
import {HttpUrlEncodingCodec} from '@angular/common/http';

/** Dashboard section owned by the Fleet plugin. */
@Component({
  selector: 'app-fleet-dashboard-section',
  imports: [
    SectionHeaderComponent,
    VehicleRowComponent,
    SkeletonRowComponent,
    AnimateOnChangeDirective,
  ],
  templateUrl: './fleet-dashboard-section.component.html',
  styleUrl: './fleet-dashboard-section.component.css',
})
export class FleetDashboardSectionComponent {
  private readonly data = inject(FleetDataService);
  private readonly router = inject(Router);

  readonly loading = this.data.loadingVans;
  readonly dataVersion = this.data.version;
  readonly vehicles = this.data.vehicles;
  readonly skeletonRows = [1, 2, 3];

  constructor() {
    this.data.ensureLoadedSummaryVans();
  }

  openVehicle(vehicle: VanSummary): void {
    void this.router.navigate(['/plugins', 'fleet', 'vehicle', vehicle.id]);
  }
}
