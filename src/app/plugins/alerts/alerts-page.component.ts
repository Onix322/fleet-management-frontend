import { Component, inject } from '@angular/core';
import {
  AnimateOnChangeDirective,
  PageHeaderComponent,
  PlatformBusService,
  SectionHeaderComponent,
  SkeletonComponent,
  SkeletonRowComponent,
  StatItemComponent,
} from '../../plugin-sdk';
import { Alert } from '../../models/fleet.models';
import { AlertRowComponent } from './components/alert-row/alert-row.component';
import { AlertsDataService } from './alerts-data.service';

@Component({
  selector: 'app-alerts-page',
  imports: [
    PageHeaderComponent,
    SectionHeaderComponent,
    StatItemComponent,
    AlertRowComponent,
    SkeletonComponent,
    SkeletonRowComponent,
    AnimateOnChangeDirective,
  ],
  templateUrl: './alerts-page.component.html',
  styleUrl: './alerts-page.component.css',
})
export class AlertsPageComponent {
  private readonly data = inject(AlertsDataService);
  private readonly bus = inject(PlatformBusService);

  readonly loading = this.data.loading;
  readonly dataVersion = this.data.version;
  readonly alerts = this.data.alerts;
  readonly expiringTuv = this.data.expiringTuv;
  readonly newDamages = this.data.newDamages;
  readonly statSkeletons = [1, 2, 3];
  readonly skeletonRows = [1, 2, 3];

  constructor() {
    this.data.ensureLoaded();
  }

  /**
   * Alerts does not know fleet routes. It publishes the intent; the Fleet
   * plugin reacts and performs the navigation.
   */
  openAlert(alert: Alert): void {
    this.bus.publish('fleet:open-vehicle', { vehicleId: alert.vehicleId });
  }
}
