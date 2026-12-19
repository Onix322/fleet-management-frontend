import { Component, input, signal } from '@angular/core';
import { PageHeaderComponent } from '../../../plugin-sdk';
import { VehicleFormComponent } from '../components/vehicle-form/vehicle-form.component';

@Component({
  imports: [PageHeaderComponent, VehicleFormComponent],
  selector: 'app-vehicle-edit-page',
  styleUrl: './vehicle-edit-page.css',
  templateUrl: './vehicle-edit-page.html',
})
export class VehicleEditPage {
  readonly vehicleId = input<string>('');

  readonly pageTitle = signal('Edit vehicle');
  readonly pageSubtitle = signal('Changes are saved automatically as you type.');
}
