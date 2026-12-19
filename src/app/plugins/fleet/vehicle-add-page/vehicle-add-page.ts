import { Component, input, signal } from '@angular/core';
import { PageHeaderComponent } from '../../../plugin-sdk';
import { VehicleFormComponent } from '../components/vehicle-form/vehicle-form.component';

@Component({
  imports: [PageHeaderComponent, VehicleFormComponent],
  selector: 'app-vehicle-add-page',
  styleUrl: './vehicle-add-page.css',
  templateUrl: './vehicle-add-page.html',
})
export class VehicleAddPage {
  readonly draftId = input<string>('');

  readonly pageTitle = signal('Add vehicle');
  readonly pageSubtitle = signal(
    'Register a new vehicle in the fleet. Fields marked * are required.',
  );
}
