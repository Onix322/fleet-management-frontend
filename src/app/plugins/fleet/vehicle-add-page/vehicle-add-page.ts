import { Component, computed, input, signal } from '@angular/core';
import { PageHeaderComponent } from '../../../plugin-sdk';
import { VehicleFormComponent } from '../components/vehicle-form/vehicle-form.component';

@Component({
  imports: [PageHeaderComponent, VehicleFormComponent],
  selector: 'app-vehicle-add-page',
  styleUrl: './vehicle-add-page.css',
  templateUrl: './vehicle-add-page.html',
})
export class VehicleAddPage {
  readonly entryId = input<string>('');
  readonly mode = signal<'create' | 'edit'>('create');

  readonly pageTitle = computed(() =>
    this.mode() === 'edit' ? 'Edit vehicle' : 'Add vehicle',
  );
  readonly pageSubtitle = computed(() =>
    this.mode() === 'edit'
      ? 'Changes are saved automatically as you type.'
      : 'Register a new vehicle in the fleet. Fields marked * are required.',
  );
}
