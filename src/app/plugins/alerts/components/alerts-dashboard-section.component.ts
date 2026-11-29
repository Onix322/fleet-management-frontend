import { Component, inject } from '@angular/core';
import {
  AnimateOnChangeDirective,
  PlatformBusService,
  SectionHeaderComponent,
  SkeletonRowComponent,
} from '../../../plugin-sdk';
import { Alert } from '../../../models/fleet.models';
import { AlertRowComponent } from './alert-row/alert-row.component';
import { AlertsDataService } from '../alerts-data.service';

/**
 * Dashboard section owned by the Alerts plugin. It reuses the plugin's data
 * service and rows; the Dashboard only decides where the section goes.
 */
@Component({
  selector: 'app-alerts-dashboard-section',
  imports: [
    SectionHeaderComponent,
    AlertRowComponent,
    SkeletonRowComponent,
    AnimateOnChangeDirective,
  ],
  templateUrl: './alerts-dashboard-section.component.html',
  styleUrl: './alerts-dashboard-section.component.css',
})
export class AlertsDashboardSectionComponent {
  private readonly data = inject(AlertsDataService);
  private readonly bus = inject(PlatformBusService);

  readonly loading = this.data.loading;
  readonly dataVersion = this.data.version;
  readonly alerts = this.data.alerts;
  readonly skeletonRows = [1, 2];

  constructor() {
    this.data.ensureLoaded();
  }

  openAlert(alert: Alert): void {
    this.bus.publish('fleet:open-vehicle', { vehicleId: alert.vehicleId });
  }
}
