import {Component, computed, inject, input, output} from '@angular/core';
import {Router} from '@angular/router';
import {
  AnimateOnChangeDirective, NavButtonComponent, PillComponent,
  PageHeaderComponent,
  SectionHeaderComponent,
  SkeletonComponent,
  SkeletonRowComponent,
  StatItemComponent,
} from '../../../plugin-sdk';
import type {VanGetAllDto} from '../../../models/models';
import {VehicleRowComponent} from '../components/vehicle-row/vehicle-row.component';
import {FleetDataService} from '../fleet-data.service';
import {injectIsPhone} from '../phone-viewport';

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
    NavButtonComponent,
    PillComponent,
  ],
  templateUrl: './fleet-page.component.html',
  styleUrl: './fleet-page.component.css',
})
export class FleetPageComponent {
  private readonly data = inject(FleetDataService);
  private readonly router = inject(Router);

  readonly addLink: string = "/plugins/fleet/vehicle-add";
  protected readonly isPhone = injectIsPhone();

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

  openVehicle(vehicle: VanGetAllDto): void {
    void this.router.navigate(['/plugins', 'fleet', 'vehicle', vehicle.id]);
  }
}
