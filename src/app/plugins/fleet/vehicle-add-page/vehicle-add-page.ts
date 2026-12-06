import { Component, signal } from '@angular/core';
import {
  CapsuleComponent,
  FileFieldComponent,
  InputFieldComponent,
  NavButtonComponent,
  PageHeaderComponent,
  PillComponent,
  SectionHeaderComponent,
  SelectFieldComponent,
  type SelectOption,
} from '../../../plugin-sdk';

@Component({
  imports: [
    PageHeaderComponent,
    SectionHeaderComponent,
    CapsuleComponent,
    PillComponent,
    NavButtonComponent,
    InputFieldComponent,
    SelectFieldComponent,
    FileFieldComponent,
  ],
  selector: 'app-vehicle-add-page',
  styleUrl: './vehicle-add-page.css',
  templateUrl: './vehicle-add-page.html',
})
export class VehicleAddPage {
  readonly pageTitle = signal('Add vehicle');
  readonly pageSubtitle = signal(
    'Register a new vehicle in the fleet. Fields marked * are required.',
  );

  readonly ownershipOptions: readonly SelectOption[] = [
    { value: 'OWNED', label: 'Owned' },
    { value: 'RENTED', label: 'Rented' },
    { value: 'FINANCED', label: 'Financed' },
    { value: 'LEASED', label: 'Leased' },
  ];

  readonly statusOptions: readonly SelectOption[] = [
    { value: 'ACTIVE', label: 'Active' },
    { value: 'INACTIVE', label: 'Inactive' },
    { value: 'STANDBY', label: 'Standby' },
    { value: 'WORKSHOP', label: 'Workshop' },
  ];

  readonly perimeterOptions: readonly SelectOption[] = [
    { value: 'FRONT', label: 'Front' },
    { value: 'FRONT_LEFT', label: 'Front left' },
    { value: 'FRONT_RIGHT', label: 'Front right' },
    { value: 'LEFT', label: 'Left' },
    { value: 'RIGHT', label: 'Right' },
    { value: 'REAR', label: 'Rear' },
    { value: 'REAR_LEFT', label: 'Rear left' },
    { value: 'REAR_RIGHT', label: 'Rear right' },
  ];
}
